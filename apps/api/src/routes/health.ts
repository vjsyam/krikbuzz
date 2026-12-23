import { Router } from "express";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";

export const healthRouter = Router();

/**
 * Exact API contract: GET /api/health -> {"status":"ok"}
 */
healthRouter.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

/**
 * Separate readiness endpoint checking PostgreSQL and Redis connectivity.
 */
healthRouter.get("/ready", async (_req, res) => {
  let dbOk = false;
  let redisOk = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  try {
    const pong = await redis.ping();
    redisOk = pong === "PONG";
  } catch {
    redisOk = false;
  }

  const ready = dbOk && redisOk;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "degraded",
    instanceId: env.INSTANCE_ID,
    checks: {
      database: dbOk ? "up" : "down",
      redis: redisOk ? "up" : "down",
    },
    timestamp: new Date().toISOString(),
  });
});
