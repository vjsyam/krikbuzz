import type { ExtraType } from "@krikbuzz/shared";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { recordBall } from "./matchService.js";
import { flushOutboxBatch } from "./outboxService.js";
import { commentaryQueue, pushQueue, summaryQueue } from "../queues/queues.js";

const TEAM_A_BATTERS = [
  "R. Sharma",
  "Y. Jaiswal",
  "V. Kohli",
  "S. Yadav",
  "R. Pant",
  "H. Pandya",
  "R. Jadeja",
  "A. Patel",
  "J. Bumrah",
  "A. Singh",
  "K. Yadav",
];

const TEAM_B_BATTERS = [
  "T. Head",
  "M. Marsh",
  "S. Smith",
  "G. Maxwell",
  "M. Stoinis",
  "T. David",
  "M. Wade",
  "P. Cummins",
  "M. Starc",
  "A. Zampa",
  "J. Hazlewood",
];

const TEAM_A_BOWLERS = ["J. Bumrah", "A. Singh", "H. Pandya", "K. Yadav", "A. Patel"];
const TEAM_B_BOWLERS = ["M. Starc", "J. Hazlewood", "P. Cummins", "A. Zampa", "G. Maxwell"];

const WICKET_TYPES = ["caught", "bowled", "lbw", "caught & bowled", "run out"];

function generateRealisticDelivery(innings: number, totalWickets: number, legalBalls: number) {
  const roll = Math.random();
  let runs = 0;
  let extras = 0;
  let extraType: ExtraType = "NONE";
  let isWicket = false;
  let wicketType: string | null = null;

  if (roll < 0.05) {
    extraType = "WIDE";
    extras = 1;
  } else if (roll < 0.07) {
    extraType = "NO_BALL";
    extras = 1;
    runs = Math.random() < 0.4 ? 1 : 0;
  } else if (roll < 0.13) {
    isWicket = true;
    wicketType = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)] ?? "caught";
  } else if (roll < 0.36) {
    runs = 0;
  } else if (roll < 0.68) {
    runs = 1;
  } else if (roll < 0.78) {
    runs = 2;
  } else if (roll < 0.80) {
    runs = 3;
  } else if (roll < 0.93) {
    runs = 4;
  } else {
    runs = 6;
  }

  const batters = innings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
  const bowlers = innings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
  const overIndex = Math.floor(legalBalls / 6);

  const batter = batters[Math.min(totalWickets, batters.length - 1)] ?? "Batter";
  const bowler = bowlers[overIndex % bowlers.length] ?? "Bowler";

  return { runs, extras, extraType, isWicket, wicketType, batter, bowler };
}

/**
 * Generates and persists a single ball for a match, triggers outbox flush,
 * and enqueues non-blocking AI commentary / summary / wicket push jobs.
 */
export async function simulateSingleBall(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match || match.status === "COMPLETED") {
    await prisma.simulationState
      .updateMany({ where: { matchId }, data: { running: false } })
      .catch(() => undefined);
    return null;
  }

  const delivery = generateRealisticDelivery(
    match.currentInnings,
    match.totalWickets,
    match.legalBalls
  );

  // Critical path: strictly transactional DB write + outbox insert (NO AI calls)
  const result = await recordBall({
    matchId,
    ...delivery,
  });

  // Fast-path outbox publish to Redis Pub/Sub for sub-second WS delivery
  void flushOutboxBatch();

  // Async background jobs via BullMQ (errors never fail ball delivery)
  commentaryQueue
    .add(`ball-${matchId}-${result.ball.seq}`, {
      ballId: result.ball.id,
      matchId,
      fact: {
        seq: result.ball.seq,
        innings: result.ball.innings,
        over: result.ball.over,
        ballInOver: result.ball.ballInOver,
        runs: result.ball.runs,
        extras: result.ball.extras,
        extraType: result.ball.extraType,
        isWicket: result.ball.isWicket,
        wicketType: result.ball.wicketType,
        batter: result.ball.batter,
        bowler: result.ball.bowler,
        totalRuns: result.ball.totalRuns,
        totalWickets: result.ball.totalWickets,
        overs: result.ball.overs,
      },
    })
    .catch((err) => {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err), matchId },
        "Failed to enqueue commentary job"
      );
    });

  if (result.ball.isWicket) {
    pushQueue
      .add(`wicket-${matchId}-${result.ball.seq}`, {
        matchId,
        seq: result.ball.seq,
        title: `WICKET! ${result.ball.batter} is out`,
        body: `${result.ball.bowler} strikes (${result.ball.wicketType ?? "out"}). Score: ${result.ball.totalRuns}/${result.ball.totalWickets} (${result.ball.overs})`,
      })
      .catch((err) => {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err), matchId },
          "Failed to enqueue wicket push job"
        );
      });
  }

  if (result.inningsCompleted) {
    summaryQueue
      .add(`summary-${matchId}-${result.ball.innings}`, {
        matchId,
        innings: result.ball.innings,
      })
      .catch((err) => {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err), matchId },
          "Failed to enqueue innings summary job"
        );
      });
  }

  return result;
}

const lastTickByMatch = new Map<string, number>();
let simulatorTimer: NodeJS.Timeout | null = null;
let ticking = false;

/**
 * Background scheduler independent of connected WebSocket clients.
 * Reads durable SimulationState from PostgreSQL so restarts never reset seq.
 */
async function simulatorTick() {
  if (ticking) return;
  ticking = true;

  try {
    const activeStates = await prisma.simulationState.findMany({
      where: { running: true },
    });

    const now = Date.now();
    for (const state of activeStates) {
      const lastTick = lastTickByMatch.get(state.matchId) ?? 0;
      if (now - lastTick < state.intervalMs) {
        continue;
      }

      lastTickByMatch.set(state.matchId, now);
      const res = await simulateSingleBall(state.matchId);
      if (!res) continue;

      if (state.targetBalls !== null) {
        const remaining = state.targetBalls - 1;
        if (remaining <= 0) {
          await prisma.simulationState.update({
            where: { matchId: state.matchId },
            data: { running: false, targetBalls: null },
          });
        } else {
          await prisma.simulationState.update({
            where: { matchId: state.matchId },
            data: { targetBalls: remaining },
          });
        }
      }
    }
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? err.message : String(err) },
      "Simulator tick error"
    );
  } finally {
    ticking = false;
  }
}

export function startSimulatorLoop(pollMs = 250): void {
  if (simulatorTimer) return;
  simulatorTimer = setInterval(() => {
    void simulatorTick();
  }, pollMs);
  simulatorTimer.unref();
}

export function stopSimulatorLoop(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}
