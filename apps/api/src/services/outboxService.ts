import { prisma } from "../lib/prisma.js";
import { publishMatchEvent } from "../lib/redis.js";
import { logger } from "../lib/logger.js";

let isFlushing = false;
let relayTimer: NodeJS.Timeout | null = null;

/**
 * Publishes pending OutboxEvent rows to Redis Pub/Sub using FOR UPDATE SKIP LOCKED
 * so multiple API instances or workers can safely relay without duplicating events.
 */
export async function flushOutboxBatch(batchSize = 50): Promise<number> {
  if (isFlushing) return 0;
  isFlushing = true;
  let published = 0;

  try {
    await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; matchId: string; eventType: string; payload: unknown }>
      >`
        SELECT "id", "matchId", "eventType", "payload"
        FROM "OutboxEvent"
        WHERE "publishedAt" IS NULL AND "eventType" <> 'delivery_jobs'
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;

      for (const row of rows) {
        try {
          await publishMatchEvent(row.matchId, row.payload);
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
          logger.error({ err: message, outboxId: row.id }, "Failed to publish outbox event");
        }
      }
    });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "Outbox flush transaction error");
  } finally {
    isFlushing = false;
  }

  return published;
}

export function startOutboxRelay(intervalMs = 200): void {
  if (relayTimer) return;
  relayTimer = setInterval(() => {
    void flushOutboxBatch();
  }, intervalMs);
  relayTimer.unref();
}

export function stopOutboxRelay(): void {
  if (relayTimer) {
    clearInterval(relayTimer);
    relayTimer = null;
  }
}
