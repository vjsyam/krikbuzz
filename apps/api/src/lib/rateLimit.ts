import crypto from "node:crypto";
import { redis } from "./redis.js";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  limit: number;
  windowMs: number;
}

/**
 * Atomic rolling-window rate limiter backed by Redis Sorted Sets.
 * Works identically across horizontally scaled API instances.
 */
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfter = window
  if oldest[2] then
    retryAfter = math.max(1, math.ceil((tonumber(oldest[2]) + window) - now))
  end
  return {0, 0, retryAfter}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window + 1000)
return {1, limit - (count + 1), 0}
`;

export async function checkRollingRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const now = Date.now();
  const member = `${now}:${crypto.randomUUID()}`;
  const result = (await redis.eval(
    SLIDING_WINDOW_LUA,
    1,
    params.key,
    String(now),
    String(params.windowMs),
    String(params.limit),
    member
  )) as [number, number, number];

  const [allowedNum, remaining, retryAfterMs] = result;
  return {
    allowed: allowedNum === 1,
    remaining,
    retryAfterMs,
    limit: params.limit,
    windowMs: params.windowMs,
  };
}
