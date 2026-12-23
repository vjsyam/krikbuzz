import { prisma } from "../lib/prisma.js";
import { commentaryQueue, pushQueue, summaryQueue } from "../queues/queues.js";
import { toBallDTO } from "./matchService.js";
import { sendWicketPushNotifications } from "./pushService.js";
import { getMatchClientCount } from "../ws/wsServer.js";
import { logger } from "../lib/logger.js";
import { z } from "zod";

const task = z.object({ ballId: z.string(), inningsCompleted: z.boolean() });
let busy = false;

// A separate relay keeps queue backpressure off the socket fast path.
// Stable IDs make publishing safe after a crash between enqueue and acknowledgement.
export async function dispatchJobs() {
  if (busy) return;
  busy = true;
  try {
    const rows = await prisma.outboxEvent.findMany({
      where: { eventType: "delivery_jobs", publishedAt: null },
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    for (const row of rows) {
      const { ballId, inningsCompleted } = task.parse(row.payload);
      const ball = await prisma.ball.findUniqueOrThrow({ where: { id: ballId } });
      const { matchId, innings, cycle, seq } = ball;
      const fact = toBallDTO(ball);
      if (ball.isWicket && Date.now() - ball.createdAt.getTime() < 60000) {
        const pushData = {
          matchId,
          seq,
          title: "SIMULATED · Wicket! " + ball.totalRuns + "/" + ball.totalWickets,
          body: ball.batter + " out at " + fact.overs + " overs. Open the match for details.",
        };
        try {
          await pushQueue.add("wicket", pushData, { jobId: "wicket-" + ballId });
        } catch (pushErr) {
          logger.warn(
            { err: pushErr instanceof Error ? pushErr.message : String(pushErr), seq },
            "BullMQ push enqueue failed; sending wicket push directly",
          );
          await sendWicketPushNotifications(pushData).catch((err) => {
            logger.error(
              { err: err instanceof Error ? err.message : String(err), seq },
              "Direct wicket push delivery failed",
            );
          });
        }
      }
      if (inningsCompleted)
        await summaryQueue.add(
          "innings",
          { matchId, innings, cycle },
          { jobId: "summary-" + matchId + "-" + cycle + "-" + innings },
        );
      if (!ball.commentary && getMatchClientCount(matchId) > 0)
        await commentaryQueue.add(
          "ball",
          { ballId, matchId, fact },
          { jobId: "ball-" + ballId, priority: matchId === "demo" ? 1 : 5 },
        );
      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: { publishedAt: new Date(), attempts: { increment: 1 } },
      });
    }
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "Delivery jobs awaiting retry",
    );
  } finally {
    busy = false;
  }
}
