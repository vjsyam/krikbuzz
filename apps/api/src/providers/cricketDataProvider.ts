import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { CircuitBreaker } from "../ai/resilience.js";
import type { NormalizedProviderResult, ProviderCapabilities } from "./types.js";

const breaker = new CircuitBreaker(3, 60_000);
let dayKey = new Date().toISOString().slice(0, 10);
let requestsToday = 0;

function checkDailyBudget(): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) {
    dayKey = today;
    requestsToday = 0;
  }
  return requestsToday < env.CRICAPI_DAILY_REQUEST_BUDGET;
}

/**
 * Optional secondary fallback provider: CricketData.org (CricAPI).
 * Disabled by default (CRICAPI_ENABLED=false). Enforces conservative daily budget (default 90/day).
 */
export class CricketDataProviderAdapter {
  public getCapabilities(): ProviderCapabilities {
    const configured = Boolean(env.CRICAPI_ENABLED && env.CRICAPI_KEY.trim());
    return {
      provider: "cricketdata",
      configured,
      scoreSnapshots: configured,
      structuredDeliveries: false,
      completeDeliveryHistory: false,
      squads: configured,
      playingXI: false,
      fixtures: configured,
      standings: false,
      reliablePredictionLocking: false,
      wicketDetection: false,
      providerPushEvents: false,
      reason: configured
        ? `Fallback active (daily budget ${requestsToday}/${env.CRICAPI_DAILY_REQUEST_BUDGET}).`
        : "Optional fallback disabled (set CRICAPI_ENABLED=true and CRICAPI_KEY to enable).",
    };
  }

  private async safeGet(path: string): Promise<NormalizedProviderResult<unknown>> {
    const fetchedAt = new Date().toISOString();
    if (!env.CRICAPI_ENABLED || !env.CRICAPI_KEY.trim()) {
      return {
        source: "cricketdata",
        configured: false,
        available: false,
        stale: false,
        fetchedAt,
        message: "CricketData.org fallback is disabled.",
        data: null,
      };
    }

    if (!checkDailyBudget()) {
      return {
        source: "cricketdata",
        configured: true,
        available: false,
        stale: false,
        fetchedAt,
        message: `CricketData.org daily budget reached (${env.CRICAPI_DAILY_REQUEST_BUDGET}/day).`,
        data: null,
      };
    }

    const sep = path.includes("?") ? "&" : "?";
    const url = `${env.CRICAPI_BASE_URL.replace(/\/$/, "")}${path}${sep}apikey=${encodeURIComponent(env.CRICAPI_KEY.trim())}`;

    try {
      requestsToday += 1;
      const data = await breaker.execute(async () => {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) {
          logger.warn({ provider: "cricketdata", path, status: res.status }, "CricketData API failed");
          throw new Error(`CricketData API returned HTTP ${res.status}`);
        }
        return res.json();
      });
      return { source: "cricketdata", configured: true, available: true, stale: false, fetchedAt, data };
    } catch (err) {
      return {
        source: "cricketdata",
        configured: true,
        available: false,
        stale: false,
        fetchedAt,
        message: err instanceof Error ? err.message : "CricketData fallback unavailable",
        data: null,
      };
    }
  }

  public getCurrentMatches() {
    return this.safeGet("/currentMatches?offset=0");
  }

  public getSeries() {
    return this.safeGet("/series?offset=0");
  }
}

export const cricketDataProvider = new CricketDataProviderAdapter();
