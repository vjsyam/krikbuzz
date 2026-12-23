import { dispatchJobs } from "./services/jobs.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeRedis, connectRedis } from "./lib/redis.js";
import { startOutboxRelay, stopOutboxRelay } from "./services/outboxService.js";
import { startWorkers } from "./queues/worker.js";
import { closeQueues } from "./queues/queues.js";

async function bootstrapWorker() {
  await connectRedis();
  startOutboxRelay(250);
  const workers = startWorkers();
  const jobs = setInterval(() => void dispatchJobs(), 500);

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down worker gracefully");
    clearInterval(jobs);
    stopOutboxRelay();
    await Promise.allSettled(workers.map((w) => w.close()));
    await closeQueues();
    await closeRedis();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrapWorker().catch((err) => {
  logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "Worker bootstrap failed");
  process.exit(1);
});
