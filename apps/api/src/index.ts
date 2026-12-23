import http from "node:http";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeRedis, connectRedis } from "./lib/redis.js";
import { attachWebSocketServer } from "./ws/wsServer.js";
import { startOutboxRelay, stopOutboxRelay } from "./services/outboxService.js";
import { startSimulatorLoop, stopSimulatorLoop } from "./services/simulatorService.js";
import { closeQueues } from "./queues/queues.js";

async function bootstrap() {
  await connectRedis();

  const app = createApp();
  const server = http.createServer(app);

  await attachWebSocketServer(server);
  startOutboxRelay(200);
  startSimulatorLoop(250);

  server.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, instanceId: env.INSTANCE_ID, env: env.NODE_ENV },
      "Krikbuzz Live API listening"
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down API gracefully");
    stopSimulatorLoop();
    stopOutboxRelay();
    server.close();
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
