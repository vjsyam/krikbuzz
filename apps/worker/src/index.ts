import "dotenv/config";
import { z } from "zod";
import pino from "pino";
import Redis from "ioredis";
import { Worker } from "bullmq";
import { prisma, disconnectDatabase } from "@krikbuzz/database";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),
  OUTBOX_POLL_MS: z.coerce.number().int().min(50).max(5000).default(200),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid worker environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}
const env = parsed.data;

const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "krikbuzz-worker", env: env.NODE_ENV },
  redact: {
    paths: ["GEMINI_API_KEY", "GROQ_API_KEY", "VAPID_PRIVATE_KEY", "*.apiKey"],
    censor: "[REDACTED]",
  },
});

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true });
let outboxTimer: NodeJS.Timeout | null = null;
let flushing = false;

async function relayOutboxBatch(batchSize = 50): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let published = 0;

  try {
    await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; matchId: string; eventType: string; seq: number | null; payload: unknown }>
      >`
        SELECT "id", "matchId", "eventType", "seq", "payload"
        FROM "OutboxEvent"
        WHERE "publishedAt" IS NULL
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;

      for (const row of rows) {
        try {
          await redis.publish(`krikbuzz:match:${row.matchId}`, JSON.stringify(row.payload));
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: { publishedAt: new Date(), attempts: { increment: 1 } },
          });
          published += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          await tx.outboxEvent.update({
            where: { id: row.id },
            data: { attempts: { increment: 1 }, lastError: message },
          });
          logger.error(
            { errorCategory: "OUTBOX_PUBLISH", matchId: row.matchId, seq: row.seq, err: message },
            "Failed to publish outbox event"
          );
        }
      }
    });
  } catch (err) {
    logger.error(
      { errorCategory: "OUTBOX_RELAY", err: err instanceof Error ? err.message : String(err) },
      "Outbox relay transaction error"
    );
  } finally {
    flushing = false;
  }

  return published;
}

async function main() {
  await redis.connect();
  outboxTimer = setInterval(() => void relayOutboxBatch(), env.OUTBOX_POLL_MS);

  const connection = { url: env.REDIS_URL };
  const commentaryWorker = new Worker(
    "krikbuzz-commentary",
    async (job) => {
      logger.info({ jobId: job.id, matchId: job.data?.matchId }, "Processing commentary job");
      return { processed: true };
    },
    { connection, concurrency: 4 }
  );

  const summaryWorker = new Worker(
    "krikbuzz-summary",
    async (job) => {
      logger.info({ jobId: job.id, matchId: job.data?.matchId }, "Processing summary job");
      return { processed: true };
    },
    { connection, concurrency: 2 }
  );

  const pushWorker = new Worker(
    "krikbuzz-push",
    async (job) => {
      logger.info({ jobId: job.id, matchId: job.data?.matchId }, "Processing push job");
      return { processed: true };
    },
    { connection, concurrency: 4 }
  );

  logger.info("Krikbuzz worker service started (outbox relay + BullMQ)");

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down worker gracefully");
    if (outboxTimer) clearInterval(outboxTimer);
    await Promise.allSettled([
      commentaryWorker.close(),
      summaryWorker.close(),
      pushWorker.close(),
      redis.quit(),
      disconnectDatabase(),
    ]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal(
    { errorCategory: "BOOTSTRAP", err: err instanceof Error ? err.message : String(err) },
    "Worker bootstrap failed"
  );
  process.exit(1);
});
