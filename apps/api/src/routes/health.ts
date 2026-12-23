import { Router } from "express";
import { env } from "../config/env.js";
import { getAiProvider } from "../ai/provider.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";

export const healthRouter = Router();

healthRouter.get("/health", async (_req, res) => {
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

  res.status(200).json({
    status: "ok",
    instanceId: env.INSTANCE_ID,
    db: dbOk ? "up" : "down",
    redis: redisOk ? "up" : "down",
    aiConfigured: getAiProvider().configured,
    aiProvider: getAiProvider().name,
    timestamp: new Date().toISOString(),
  });
});
