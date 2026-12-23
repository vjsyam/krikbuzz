import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { CircuitBreaker } from "../ai/resilience.js";
import {
  IPL_FRANCHISE_CODES,
  type IplFranchiseCode,
  type NormalizedProviderResult,
  type ProviderCapabilities,
} from "./types.js";

const CACHE_TTL_MS = 5 * 60_000; // 5 min cache (upstream scrapes on demand & sleeps)

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const iplCache = new Map<string, CacheEntry<unknown>>();
const iplInFlight = new Map<string, Promise<unknown>>();
const breaker = new CircuitBreaker(3, 60_000);

export class IplProvider {
  public getCapabilities(): ProviderCapabilities {
    return {
      provider: "ipl",
      configured: env.IPL_API_ENABLED,
      scoreSnapshots: env.IPL_API_ENABLED,
      structuredDeliveries: false,
      completeDeliveryHistory: false,
      squads: env.IPL_API_ENABLED,
      playingXI: false,
      fixtures: env.IPL_API_ENABLED,
      standings: env.IPL_API_ENABLED,
      reliablePredictionLocking: false,
      wicketDetection: false,
      providerPushEvents: false,
      reason: env.IPL_API_ENABLED
        ? "Supplementary scraping-based provider (season-specific). Not used for guaranteed ball-by-ball or fair prediction locking."
        : "IPL_API_ENABLED is false.",
    };
  }

  private async fetchJson<T>(path: string, ttlMs = CACHE_TTL_MS): Promise<T> {
    const now = Date.now();
    const cached = iplCache.get(path);
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }

    const existing = iplInFlight.get(path);
    if (existing) {
      return existing as Promise<T>;
    }

    const url = `${env.IPL_API_BASE_URL.replace(/\/$/, "")}${path}`;
    const promise = breaker.execute(async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) {
        logger.warn({ provider: "ipl", path, status: res.status }, "IPL API request failed");
        throw new Error(`IPL API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      iplCache.set(path, { value: data, expiresAt: Date.now() + ttlMs });
      return data;
    });

    iplInFlight.set(path, promise);
    try {
      return await promise;
    } finally {
      iplInFlight.delete(path);
    }
  }

  private async safeGet(path: string, ttlMs = CACHE_TTL_MS): Promise<NormalizedProviderResult<unknown>> {
    const fetchedAt = new Date().toISOString();
    if (!env.IPL_API_ENABLED) {
      return {
        source: "ipl",
        configured: false,
        available: false,
        stale: false,
        fetchedAt,
        message: "IPL provider is disabled via IPL_API_ENABLED=false.",
        data: null,
      };
    }

    try {
      const data = await this.fetchJson<unknown>(path, ttlMs);
      return { source: "ipl", configured: true, available: true, stale: false, fetchedAt, data };
    } catch (err) {
      const cached = iplCache.get(path);
      if (cached) {
        return {
          source: "ipl",
          configured: true,
          available: true,
          stale: true,
          fetchedAt,
          message: "Serving cached IPL data; upstream service temporarily unavailable.",
          data: cached.value,
        };
      }
      return {
        source: "ipl",
        configured: true,
        available: false,
        stale: false,
        fetchedAt,
        message: err instanceof Error ? err.message : "IPL supplementary API unavailable",
        data: null,
      };
    }
  }

  public getSchedule() {
    return this.safeGet(`/ipl-${encodeURIComponent(env.IPL_API_SEASON)}-schedule`);
  }

  public getPointsTable() {
    return this.safeGet(`/ipl-${encodeURIComponent(env.IPL_API_SEASON)}-points-table`);
  }

  public getWinners() {
    return this.safeGet("/ipl-winners", 60 * 60_000);
  }

  public getSquad(code: string) {
    const normalized = code.trim().toLowerCase() as IplFranchiseCode;
    if (!IPL_FRANCHISE_CODES.includes(normalized)) {
      return Promise.resolve<NormalizedProviderResult<unknown>>({
        source: "ipl",
        configured: env.IPL_API_ENABLED,
        available: false,
        stale: false,
        fetchedAt: new Date().toISOString(),
        message: `Unsupported IPL franchise code: ${code}`,
        data: null,
      });
    }
    return this.safeGet(`/squad/${normalized}`, 15 * 60_000);
  }
}

export const iplProvider = new IplProvider();
