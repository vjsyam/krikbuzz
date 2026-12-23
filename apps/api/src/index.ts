import { ensureFixtures } from "./services/fixtures.js";
import { dispatchJobs } from "./services/jobs.js";
import http from "node:http";
import type { Worker } from "bullmq";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeRedis, connectRedis } from "./lib/redis.js";
import { attachWebSocketServer } from "./ws/wsServer.js";
import { startOutboxRelay, stopOutboxRelay } from "./services/outboxService.js";
import { startSimulatorLoop, stopSimulatorLoop } from "./services/simulatorService.js";
import { startWorkers } from "./queues/worker.js";
import { closeQueues } from "./queues/queues.js";

async function bootstrap() {
  await connectRedis();
  if (env.DEMO_ENABLED) await ensureFixtures();

  const app = createApp();
  const server = http.createServer(app);

  await attachWebSocketServer(server);
  startOutboxRelay(200);
  if (env.DEMO_ENABLED) startSimulatorLoop();

  // Single-service deployments (e.g. Render) run BullMQ workers + delivery_jobs
  // dispatcher inside the API process so commentary (M6a), summaries (G2), and
  // wicket push notifications (B1) execute automatically. Set EMBEDDED_WORKER=false
  // when running a dedicated worker container (e.g. Docker Compose).
  let workers: Worker[] = [];
  let jobsTimer: NodeJS.Timeout | null = null;
  if (env.EMBEDDED_WORKER) {
    workers = startWorkers();
    jobsTimer = setInterval(() => void dispatchJobs(), 500);
    jobsTimer.unref();
    logger.info("Embedded BullMQ worker and delivery job dispatcher enabled");
  }

  server.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, instanceId: env.INSTANCE_ID, env: env.NODE_ENV, embeddedWorker: env.EMBEDDED_WORKER },
      "Krikbuzz Live API listening",
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down API gracefully");
    stopSimulatorLoop();
    stopOutboxRelay();
    if (jobsTimer) clearInterval(jobsTimer);
    server.close();
    await Promise.allSettled(workers.map((w) => w.close()));
    await closeQueues();
    await closeRedis();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "API bootstrap failed");
  process.exit(1);
});
