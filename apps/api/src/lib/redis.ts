import Redis from "ioredis";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

export function matchChannel(matchId: string): string {
  return `krikbuzz:match:${matchId}`;
}

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: true,
});

export const redisSub = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: true,
});

redis.on("error", (err) => {
  logger.error({ err: err.message }, "Redis command client error");
});

redisSub.on("error", (err) => {
  logger.error({ err: err.message }, "Redis subscriber client error");
});

export async function connectRedis(): Promise<void> {
  await Promise.all([
    redis.status === "ready" || redis.status === "connecting" ? Promise.resolve() : redis.connect(),
    redisSub.status === "ready" || redisSub.status === "connecting"
      ? Promise.resolve()
      : redisSub.connect(),
  ]);
}

export async function publishMatchEvent(matchId: string, event: unknown): Promise<void> {
  await redis.publish(matchChannel(matchId), JSON.stringify(event));
}

export async function closeRedis(): Promise<void> {
  await Promise.allSettled([redis.quit(), redisSub.quit()]);
}
