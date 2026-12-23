import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { CircuitBreaker } from "../ai/resilience.js";
import type {
  CricketCategory,
  DiscoveredSeries,
  NormalizedMatchStatus,
  NormalizedMatchSummary,
  NormalizedProviderResult,
  ProviderCapabilities,
} from "./types.js";

const CACHE_TTL_LIVE_MS = 15_000;
const CACHE_TTL_LIST_MS = 60_000;
const CACHE_TTL_SERIES_MS = 15 * 60_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const breaker = new CircuitBreaker(3, 60_000);

function mapCricbuzzState(state: string | undefined, status: string | undefined): NormalizedMatchStatus {
  const s = `${state ?? ""} ${status ?? ""}`.toLowerCase();
  if (s.includes("stumps")) return "STUMPS";
  if (s.includes("innings break")) return "INNINGS_BREAK";
  if (s.includes("rain") || s.includes("wet") || s.includes("delay")) return "DELAYED";
  if (s.includes("interrupt") || s.includes("suspend")) return "INTERRUPTED";
  if (s.includes("abandon")) return "ABANDONED";
  if (s.includes("cancel")) return "CANCELLED";
  if (s.includes("complete") || s.includes("won") || s.includes("drawn") || s.includes("tied")) {
    return "COMPLETED";
  }
  if (s.includes("preview") || s.includes("upcoming") || s.includes("starts")) return "UPCOMING";
  if (s.includes("in progress") || s.includes("live") || s.includes("opt to")) return "LIVE";
  return "UNKNOWN";
}

function mapCategory(matchType: string | undefined, seriesName: string | undefined): CricketCategory {
  const combined = `${matchType ?? ""} ${seriesName ?? ""}`.toLowerCase();
  if (combined.includes("women") || combined.includes("wpl")) return "women";
  if (combined.includes("international")) return "international";
  if (combined.includes("league") || combined.includes("ipl") || combined.includes("bbl") || combined.includes("psl")) {
    return "franchise";
  }
  return "domestic";
}

function parseInningsScore(
  obj: Record<string, unknown> | undefined
): { runs: number; wickets: number; overs: string } | undefined {
  if (!obj) return undefined;
  const runs = Number(obj.runs);
  const wickets = Number(obj.wickets ?? 0);
  const overs = obj.overs !== undefined ? String(obj.overs) : "0.0";
  if (!Number.isFinite(runs)) return undefined;
  return { runs, wickets: Number.isFinite(wickets) ? wickets : 0, overs };
}

export function normalizeCricbuzzMatchList(
  payload: unknown,
  fetchedAt: string
): NormalizedMatchSummary[] {
  const results: NormalizedMatchSummary[] = [];
  if (!payload || typeof payload !== "object") return results;

  const typeMatches = (payload as { typeMatches?: unknown }).typeMatches;
  if (!Array.isArray(typeMatches)) return results;

  for (const typeGroup of typeMatches) {
    if (!typeGroup || typeof typeGroup !== "object") continue;
    const matchType = String((typeGroup as { matchType?: unknown }).matchType ?? "");
    const seriesMatches = (typeGroup as { seriesMatches?: unknown }).seriesMatches;
    if (!Array.isArray(seriesMatches)) continue;

    for (const sEntry of seriesMatches) {
      if (!sEntry || typeof sEntry !== "object") continue;
      const wrapper = (sEntry as { seriesAdWrapper?: { seriesName?: string; matches?: unknown[] } })
        .seriesAdWrapper;
      if (!wrapper || !Array.isArray(wrapper.matches)) continue;
      const seriesName = wrapper.seriesName ?? "Cricket Series";

      for (const m of wrapper.matches) {
        if (!m || typeof m !== "object") continue;
        const info = (m as { matchInfo?: Record<string, unknown> }).matchInfo;
        const score = (m as { matchScore?: Record<string, Record<string, Record<string, unknown>>> })
          .matchScore;
        if (!info || info.matchId === undefined) continue;

        const externalId = String(info.matchId);
        const team1 = (info.team1 ?? {}) as Record<string, unknown>;
        const team2 = (info.team2 ?? {}) as Record<string, unknown>;
        const venueInfo = (info.venueInfo ?? {}) as Record<string, unknown>;
        const startMs = info.startDate ? Number(info.startDate) : Number.NaN;

        results.push({
          id: `cb-${externalId}`,
          externalId,
          source: "cricbuzz",
          seriesName,
          matchDesc: String(info.matchDesc ?? ""),
          format: String(info.matchFormat ?? "UNKNOWN"),
          category: mapCategory(matchType, seriesName),
          status: mapCricbuzzState(String(info.state ?? ""), String(info.status ?? "")),
          statusText: String(info.status ?? info.state ?? "Scheduled"),
          venue: [venueInfo.ground, venueInfo.city].filter(Boolean).join(", ") || "TBD",
          startDateIso: Number.isFinite(startMs) ? new Date(startMs).toISOString() : null,
          teamA: {
            name: String(team1.teamName ?? "Team A"),
            shortName: String(team1.teamSName ?? "TMA"),
            innings1: parseInningsScore(score?.team1Score?.inngs1),
            innings2: parseInningsScore(score?.team1Score?.inngs2),
          },
          teamB: {
            name: String(team2.teamName ?? "Team B"),
            shortName: String(team2.teamSName ?? "TMB"),
            innings1: parseInningsScore(score?.team2Score?.inngs1),
            innings2: parseInningsScore(score?.team2Score?.inngs2),
          },
          freshness: "live",
          fetchedAt,
        });
      }
    }
  }

  return results;
}

/**
 * Dynamically extracts Indian Premier League series from Cricbuzz `series/v1/league` payload.
 * Explicitly excludes Women's Premier League (WPL) and unrelated franchise leagues.
 */
export function extractIplSeriesFromCricbuzz(payload: unknown): DiscoveredSeries[] {
  const found: DiscoveredSeries[] = [];
  if (!payload || typeof payload !== "object") return found;

  const list = (payload as { seriesMapProto?: Array<{ series?: Array<Record<string, unknown>> }> })
    .seriesMapProto;
  if (!Array.isArray(list)) return found;

  for (const monthGroup of list) {
    if (!Array.isArray(monthGroup.series)) continue;
    for (const s of monthGroup.series) {
      const name = String(s.name ?? "");
      const lower = name.toLowerCase();
      const isIpl =
        (lower.includes("indian premier league") || /\bipl\b/i.test(name)) &&
        !lower.includes("women") &&
        !lower.includes("wpl");
      if (!isIpl || s.id === undefined) continue;

      const yearMatch = name.match(/\b(20\d{2})\b/);
      const startMs = s.startDt ? Number(s.startDt) : Number.NaN;
      const endMs = s.endDt ? Number(s.endDt) : Number.NaN;

      found.push({
        seriesId: String(s.id),
        name,
        season: yearMatch?.[1] ?? null,
        startDateIso: Number.isFinite(startMs) ? new Date(startMs).toISOString() : null,
        endDateIso: Number.isFinite(endMs) ? new Date(endMs).toISOString() : null,
        source: "cricbuzz",
      });
    }
  }

  return found;
}

export class CricbuzzProvider {
  public getCapabilities(): ProviderCapabilities {
    const configured = Boolean(env.CRICKET_API_ENABLED && env.CRICBUZZ_API_KEY.trim());
    return {
      provider: "cricbuzz",
      configured,
      scoreSnapshots: configured,
      structuredDeliveries: configured,
      completeDeliveryHistory: false,
      squads: configured,
      playingXI: configured,
      fixtures: configured,
      standings: configured,
      reliablePredictionLocking: false,
      wicketDetection: configured,
      providerPushEvents: false,
      reason: configured
        ? undefined
        : "CRICBUZZ_API_KEY is not configured. Set it in .env / hosting env to enable live real-world matches and dynamic IPL discovery.",
    };
  }

  private async fetchJson<T>(path: string, ttlMs: number): Promise<T> {
    const now = Date.now();
    const cached = memoryCache.get(path);
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }

    const existingFlight = inFlight.get(path);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }

    const url = `${env.CRICBUZZ_API_BASE_URL.replace(/\/$/, "")}${path}`;
    const promise = breaker.execute(async () => {
      const res = await fetch(url, {
        headers: {
          "x-rapidapi-key": env.CRICBUZZ_API_KEY.trim(),
          "x-rapidapi-host": env.CRICBUZZ_API_HOST.trim(),
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        logger.warn({ provider: "cricbuzz", path, status: res.status }, "Cricbuzz API request failed");
        throw new Error(`Cricbuzz API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      memoryCache.set(path, { value: data, expiresAt: Date.now() + ttlMs });
      return data;
    });

    inFlight.set(path, promise);
    try {
      return await promise;
    } finally {
      inFlight.delete(path);
    }
  }

  private async safeCall<T>(
    path: string,
    ttlMs: number,
    transform: (raw: unknown) => T,
    emptyValue: T
  ): Promise<NormalizedProviderResult<T>> {
    const fetchedAt = new Date().toISOString();
    if (!env.CRICKET_API_ENABLED || !env.CRICBUZZ_API_KEY.trim()) {
      return {
        source: "cricbuzz",
        configured: false,
        available: false,
        stale: false,
        fetchedAt,
        message: "CRICBUZZ_API_KEY is not configured on the server.",
        data: emptyValue,
      };
    }

    try {
      const raw = await this.fetchJson<unknown>(path, ttlMs);
      return {
        source: "cricbuzz",
        configured: true,
        available: true,
        stale: false,
        fetchedAt,
        data: transform(raw),
      };
    } catch (err) {
      const cached = memoryCache.get(path);
      if (cached) {
        return {
          source: "cricbuzz",
          configured: true,
          available: true,
          stale: true,
          fetchedAt,
          message: "Serving cached snapshot; upstream provider temporarily unavailable.",
          data: transform(cached.value),
        };
      }
      return {
        source: "cricbuzz",
        configured: true,
        available: false,
        stale: false,
        fetchedAt,
        message: err instanceof Error ? err.message : "Cricbuzz provider unavailable",
        data: emptyValue,
      };
    }
  }

  public getLiveMatches() {
    const fetchedAt = new Date().toISOString();
    return this.safeCall("/matches/v1/live", CACHE_TTL_LIVE_MS, (r) => normalizeCricbuzzMatchList(r, fetchedAt), []);
  }

  public getUpcomingMatches() {
    const fetchedAt = new Date().toISOString();
    return this.safeCall("/matches/v1/upcoming", CACHE_TTL_LIST_MS, (r) => normalizeCricbuzzMatchList(r, fetchedAt), []);
  }

  public getRecentMatches() {
    const fetchedAt = new Date().toISOString();
    return this.safeCall("/matches/v1/recent", CACHE_TTL_LIST_MS, (r) => normalizeCricbuzzMatchList(r, fetchedAt), []);
  }

  public getScorecard(matchId: string) {
    return this.safeCall(`/mcenter/v1/${encodeURIComponent(matchId)}/scard`, CACHE_TTL_LIVE_MS, (r) => r, null);
  }

  public getSeries(type: "international" | "league" | "domestic" | "women") {
    return this.safeCall(`/series/v1/${type}`, CACHE_TTL_SERIES_MS, (r) => r, null);
  }

  public discoverIplSeries() {
    return this.safeCall(
      "/series/v1/league",
      CACHE_TTL_SERIES_MS,
      (r) => extractIplSeriesFromCricbuzz(r),
      []
    );
  }

  public getSeriesPointsTable(seriesId: string) {
    return this.safeCall(
      `/stats/v1/series/${encodeURIComponent(seriesId)}/points-table`,
      CACHE_TTL_LIST_MS,
      (r) => r,
      null
    );
  }

  public getSeriesSquads(seriesId: string) {
    return this.safeCall(
      `/series/v1/${encodeURIComponent(seriesId)}/squads`,
      CACHE_TTL_SERIES_MS,
      (r) => r,
      null
    );
  }

  public getSeriesMatches(seriesId: string) {
    return this.safeCall(
      `/series/v1/${encodeURIComponent(seriesId)}`,
      CACHE_TTL_LIST_MS,
      (r) => r,
      null
    );
  }
}

export const cricbuzzProvider = new CricbuzzProvider();
