import { Worker } from "bullmq";
import { env } from "../config/env.js";
import { getAiProvider } from "../ai/provider.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";

import { generateAndSaveInningsSummary } from "../services/summaryService.js";
import { sendWicketPushNotifications } from "../services/pushService.js";
import type { CommentaryJobData, SummaryJobData, WicketPushJobData } from "./queues.js";

const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };

export function startWorkers(): Worker[] {
  const commentaryWorker = new Worker<CommentaryJobData>(
    "krikbuzz-commentary",
    async (job) => {
      const ai = getAiProvider();
      if (!ai.configured) {
        return { skipped: true, reason: "ai_unconfigured" };
      }

      // Never let a stale backlog starve fresh live deliveries on screen.
      if (Date.now() - job.timestamp > 90_000) {
        return { skipped: true, reason: "stale" };
      }

      const saved = await prisma.ball.findUnique({
        where: { id: job.data.ballId },
        select: { commentary: true },
      });
      if (!saved || saved.commentary) return { skipped: true };
      const commentary = await ai.generateCommentary(job.data.fact);
      if (!commentary) {
        throw new Error("No verified commentary");
      }

      await prisma.$transaction(async (tx) => {
        if (
          !(
            await tx.ball.updateMany({
              where: { id: job.data.ballId, commentary: null },
              data: { commentary },
            })
          ).count
        )
          return;
        await tx.outboxEvent.create({
          data: {
            matchId: job.data.matchId,
            eventType: "commentary",
            payload: { type: "commentary", matchId: job.data.matchId, seq: job.data.fact.seq, commentary },
          },
        });
      });

      return { ok: true, seq: job.data.fact.seq };
    },
    { connection, concurrency: env.COMMENTARY_CONCURRENCY },
  );

  const summaryWorker = new Worker<SummaryJobData>(
    "krikbuzz-summary",
    async (job) => {
      const summary = await generateAndSaveInningsSummary(job.data.matchId, job.data.innings, job.data.cycle);
      return summary ? { ok: true, innings: summary.innings } : { skipped: true };
    },
    { connection, concurrency: 2 },
  );

  const pushWorker = new Worker<WicketPushJobData>(
    "krikbuzz-push",
    async (job) => {
      if (Date.now() - job.timestamp > 60000) return { skipped: true };
      const sent = await sendWicketPushNotifications(job.data);
      return { sent };
    },
    { connection, concurrency: 4 },
  );

  for (const w of [commentaryWorker, summaryWorker, pushWorker]) {
    w.on("failed", (job, err) => {
      logger.error({ queue: w.name, jobId: job?.id, err: err.message }, "Background worker job failed");
    });
  }

  logger.info("BullMQ workers started (commentary, summary, push)");
  return [commentaryWorker, summaryWorker, pushWorker];
}
