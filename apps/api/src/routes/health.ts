import { Router } from "express";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";

export const healthRouter = Router();

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Health check timeout")), ms);
    timer.unref();
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Exact API contract: GET /api/health -> {"status":"ok"}
 */
healthRouter.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

/**
 * Separate readiness endpoint checking PostgreSQL and Redis connectivity.
 * Uses bounded timeouts so a down dependency returns 503 promptly instead of hanging.
 */
healthRouter.get("/ready", async (_req, res) => {
  let dbOk = false;
  let redisOk = false;

  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 1500);
    dbOk = true;
  } catch {
    dbOk = false;
  }

  try {
    if (redis.status === "ready") {
      const pong = await withTimeout(redis.ping(), 1500);
      redisOk = pong === "PONG";
    } else {
      redisOk = false;
    }
  } catch {
    redisOk = false;
  }

  const ready = dbOk && redisOk;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "degraded",
    instanceId: env.INSTANCE_ID,
    revision:
      (process.env.RENDER_GIT_COMMIT ?? process.env.GIT_SHA ?? "")
        .match(/^[0-9a-f]{7,40}$/)?.[0]
        ?.slice(0, 12) ?? null,
    checks: {
      database: dbOk ? "up" : "down",
      redis: redisOk ? "up" : "down",
    },
    timestamp: new Date().toISOString(),
  });
});
