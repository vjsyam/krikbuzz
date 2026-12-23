import { Worker } from "bullmq";
import { env } from "../config/env.js";
import { getAiProvider } from "../ai/provider.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { publishMatchEvent } from "../lib/redis.js";
import { generateAndSaveInningsSummary } from "../services/summaryService.js";
import { sendWicketPushNotifications } from "../services/pushService.js";
import type { CommentaryJobData, SummaryJobData, WicketPushJobData } from "./queues.js";

const connection = { url: env.REDIS_URL };

export function startWorkers(): Worker[] {
  const commentaryWorker = new Worker<CommentaryJobData>(
    "krikbuzz-commentary",
    async (job) => {
      const ai = getAiProvider();
      if (!ai.configured) {
        return { skipped: true, reason: "ai_unconfigured" };
      }

      const commentary = await ai.generateCommentary(job.data.fact);
      if (!commentary) {
        return { skipped: true, reason: "empty_commentary" };
      }

      await prisma.ball.update({
        where: { id: job.data.ballId },
        data: { commentary },
      });

      await publishMatchEvent(job.data.matchId, {
        type: "commentary",
        matchId: job.data.matchId,
        seq: job.data.fact.seq,
        commentary,
      });

      return { ok: true, seq: job.data.fact.seq };
    },
    { connection, concurrency: 4 }
  );

  const summaryWorker = new Worker<SummaryJobData>(
    "krikbuzz-summary",
    async (job) => {
      const summary = await generateAndSaveInningsSummary(job.data.matchId, job.data.innings);
      return summary ? { ok: true, innings: summary.innings } : { skipped: true };
    },
    { connection, concurrency: 2 }
  );

  const pushWorker = new Worker<WicketPushJobData>(
    "krikbuzz-push",
    async (job) => {
      const sent = await sendWicketPushNotifications(job.data);
      return { sent };
    },
    { connection, concurrency: 4 }
  );

  for (const w of [commentaryWorker, summaryWorker, pushWorker]) {
    w.on("failed", (job, err) => {
      logger.error(
        { queue: w.name, jobId: job?.id, err: err.message },
        "Background worker job failed"
      );
    });
  }

  logger.info("BullMQ workers started (commentary, summary, push)");
  return [commentaryWorker, summaryWorker, pushWorker];
}
