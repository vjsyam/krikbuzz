import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { recordBall } from "./matchService.js";
import { flushOutboxBatch } from "./outboxService.js";
import { sendWicketPushNotifications } from "./pushService.js";

export async function simulateSingleBall(matchId: string, scheduled = false) {
  const result = await recordBall({ matchId, scheduled });
  if (result) {
    void flushOutboxBatch();
    if (result.ball.isWicket) {
      void sendWicketPushNotifications({
        matchId,
        seq: result.ball.seq,
        title: `SIMULATED · Wicket! ${result.ball.totalRuns}/${result.ball.totalWickets}`,
        body: `${result.ball.batter} out at ${result.ball.overs} overs. Open the match for details.`,
      }).catch((err) => {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err), matchId, seq: result.ball.seq },
          "Immediate wicket push dispatch failed",
        );
      });
    }
  }
  return result;
}

let simulatorTimer: NodeJS.Timeout | null = null;
let ticking = false;

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const states = await prisma.$queryRaw<Array<{ matchId: string }>>`
      SELECT "matchId" FROM "SimulationState"
      WHERE running AND "updatedAt" + "intervalMs" * interval '1 millisecond' <= (clock_timestamp() AT TIME ZONE 'UTC')
      ORDER BY ("matchId"='demo') DESC, "updatedAt" LIMIT 16`;
    for (const { matchId } of states) {
      try {
        await simulateSingleBall(matchId, true);
      } catch {
        logger.error({ matchId }, "Delivery transaction failed");
      }
    }
  } catch {
    logger.error("Scheduler could not read pending matches");
  } finally {
    ticking = false;
  }
}

export function startSimulatorLoop(pollMs = 125) {
  if (simulatorTimer) return;
  simulatorTimer = setInterval(() => void tick(), pollMs);
  simulatorTimer.unref();
}
export function stopSimulatorLoop() {
  if (simulatorTimer) clearInterval(simulatorTimer);
  simulatorTimer = null;
}
