import "dotenv/config";
import { z } from "zod";
import pino from "pino";
import Redis from "ioredis";
import { prisma, disconnectDatabase } from "@krikbuzz/database";
import {
  applyDelivery,
  getBucketForRuns,
  type DismissalType,
  type ExtraType,
} from "@krikbuzz/cricket-engine";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),
  SIMULATOR_POLL_MS: z.coerce.number().int().min(100).max(10000).default(500),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid simulator environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}
const env = parsed.data;

const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "krikbuzz-simulator", env: env.NODE_ENV },
});

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true });

function pickDelivery(batter: string, nonStriker: string, bowler: string) {
  const roll = Math.random();
  let batterRuns = 0;
  let extras = 0;
  let extrasType: ExtraType = "NONE";
  let isWicket = false;
  let dismissalType: DismissalType | null = null;

  if (roll < 0.05) {
    extrasType = "WIDE";
    extras = 1;
  } else if (roll < 0.07) {
    extrasType = "NO_BALL";
    extras = 1;
    batterRuns = Math.random() < 0.4 ? 1 : 0;
  } else if (roll < 0.13) {
    isWicket = true;
    const types: DismissalType[] = ["caught", "bowled", "lbw", "run_out"];
    dismissalType = types[Math.floor(Math.random() * types.length)] ?? "caught";
  } else if (roll < 0.36) {
    batterRuns = 0;
  } else if (roll < 0.68) {
    batterRuns = 1;
  } else if (roll < 0.78) {
    batterRuns = 2;
  } else if (roll < 0.92) {
    batterRuns = 4;
  } else {
    batterRuns = 6;
  }

  return { batterRuns, extras, extrasType, isWicket, dismissalType, batter, nonStriker, bowler };
}

/**
 * Persists one delivery atomically inside PostgreSQL using row locking.
 * Never resets Match.lastSeq — when a match cycle completes, a new MatchCycle starts
 * while `seq` continues strictly monotonically.
 */
async function stepMatch(matchId: string): Promise<void> {
  const startedAt = Date.now();

  const ballEvent = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: string;
        oversLimit: number;
        teamAId: string;
        teamBId: string;
        currentCycle: number;
        currentInnings: number;
        lastSeq: number;
      }>
    >`SELECT "id", "status", "oversLimit", "teamAId", "teamBId", "currentCycle", "currentInnings", "lastSeq" FROM "Match" WHERE "id" = ${matchId} FOR UPDATE`;

    const match = locked[0];
    if (!match) return null;

    let cycle = await tx.matchCycle.findUnique({
      where: {
        matchId_cycleNumber: { matchId: match.id, cycleNumber: match.currentCycle },
      },
    });

    if (!cycle) {
      cycle = await tx.matchCycle.create({
        data: {
          matchId: match.id,
          cycleNumber: match.currentCycle,
          teamAId: match.teamAId,
          teamBId: match.teamBId,
        },
      });
    }

    let innings = await tx.innings.findUnique({
      where: {
        cycleId_inningsNumber: { cycleId: cycle.id, inningsNumber: match.currentInnings },
      },
    });

    if (!innings) {
      const battingTeamId = match.currentInnings === 1 ? match.teamAId : match.teamBId;
      const bowlingTeamId = match.currentInnings === 1 ? match.teamBId : match.teamAId;
      innings = await tx.innings.create({
        data: {
          cycleId: cycle.id,
          inningsNumber: match.currentInnings,
          battingTeamId,
          bowlingTeamId,
        },
      });
    }

    const batters = await tx.player.findMany({
      where: { teamId: innings.battingTeamId },
      orderBy: { battingOrder: "asc" },
    });
    const bowlers = await tx.player.findMany({
      where: { teamId: innings.bowlingTeamId },
      orderBy: { battingOrder: "desc" },
    });

    const batter = batters[Math.min(innings.wickets, Math.max(0, batters.length - 1))]?.name ?? "Batter";
    const nonStriker =
      batters[Math.min(innings.wickets + 1, Math.max(0, batters.length - 1))]?.name ?? "Non-striker";
    const bowler = bowlers[Math.floor(innings.legalBalls / 6) % Math.max(1, bowlers.length)]?.name ?? "Bowler";

    const currentOverNumber = Math.floor(innings.legalBalls / 6) + 1;
    const prevDeliveriesInOver = await tx.ball.count({
      where: { cycleId: cycle.id, inningsNumber: innings.inningsNumber, overNumber: currentOverNumber },
    });

    const delivery = pickDelivery(batter, nonStriker, bowler);
    const outcome = applyDelivery(
      {
        inningsNumber: innings.inningsNumber,
        runs: innings.runs,
        wickets: innings.wickets,
        legalBalls: innings.legalBalls,
        oversLimit: match.oversLimit,
        target: innings.target,
      },
      delivery,
      prevDeliveriesInOver
    );

    const nextSeq = match.lastSeq + 1;

    const ball = await tx.ball.create({
      data: {
        matchId: match.id,
        cycleId: cycle.id,
        seq: nextSeq,
        inningsNumber: outcome.inningsNumber,
        overNumber: outcome.overNumber,
        deliveryNumber: outcome.deliveryNumber,
        legalBallIndex: outcome.legalBallIndex,
        batter: delivery.batter,
        nonStriker: delivery.nonStriker,
        bowler: delivery.bowler,
        batterRuns: delivery.batterRuns,
        extras: delivery.extras,
        extrasType: delivery.extrasType,
        totalRuns: outcome.totalRuns,
        isLegal: outcome.isLegal,
        isWicket: delivery.isWicket,
        dismissalType: delivery.dismissalType,
        postRuns: outcome.postRuns,
        postWickets: outcome.postWickets,
        postLegalBalls: outcome.postLegalBalls,
        description: outcome.description,
      },
    });

    // Ensure OverResult tracks actual runs accurately
    const existingOver = await tx.overResult.findUnique({
      where: {
        cycleId_inningsNumber_overNumber: {
          cycleId: cycle.id,
          inningsNumber: outcome.inningsNumber,
          overNumber: outcome.overNumber,
        },
      },
    });
    const overRuns = (existingOver?.actualRuns ?? 0) + outcome.totalRuns;
    await tx.overResult.upsert({
      where: {
        cycleId_inningsNumber_overNumber: {
          cycleId: cycle.id,
          inningsNumber: outcome.inningsNumber,
          overNumber: outcome.overNumber,
        },
      },
      create: {
        cycleId: cycle.id,
        inningsNumber: outcome.inningsNumber,
        overNumber: outcome.overNumber,
        actualRuns: overRuns,
        actualBucket: getBucketForRuns(overRuns) === "0-5" ? "LOW" : getBucketForRuns(overRuns) === "6-10" ? "MEDIUM" : "HIGH",
        completed: outcome.overCompleted || outcome.inningsCompleted,
      },
      update: {
        actualRuns: overRuns,
        actualBucket: getBucketForRuns(overRuns) === "0-5" ? "LOW" : getBucketForRuns(overRuns) === "6-10" ? "MEDIUM" : "HIGH",
        completed: outcome.overCompleted || outcome.inningsCompleted,
      },
    });

    await tx.innings.update({
      where: { id: innings.id },
      data: {
        runs: outcome.postRuns,
        wickets: outcome.postWickets,
        legalBalls: outcome.postLegalBalls,
        completed: outcome.inningsCompleted,
        completedAt: outcome.inningsCompleted ? new Date() : null,
      },
    });

    let nextCycleNumber = match.currentCycle;
    let nextInningsNumber = match.currentInnings;
    if (outcome.inningsCompleted) {
      if (match.currentInnings === 1) {
        nextInningsNumber = 2;
        await tx.innings.create({
          data: {
            cycleId: cycle.id,
            inningsNumber: 2,
            battingTeamId: match.teamBId,
            bowlingTeamId: match.teamAId,
            target: outcome.postRuns + 1,
          },
        });
      } else {
        // Complete current cycle and begin next cycle WITHOUT resetting lastSeq
        await tx.matchCycle.update({
          where: { id: cycle.id },
          data: {
            completedAt: new Date(),
            result: outcome.targetChased ? "Team B won" : "Team A defended",
          },
        });
        nextCycleNumber = match.currentCycle + 1;
        nextInningsNumber = 1;
        const newCycle = await tx.matchCycle.create({
          data: {
            matchId: match.id,
            cycleNumber: nextCycleNumber,
            teamAId: match.teamAId,
            teamBId: match.teamBId,
          },
        });
        await tx.innings.create({
          data: {
            cycleId: newCycle.id,
            inningsNumber: 1,
            battingTeamId: match.teamAId,
            bowlingTeamId: match.teamBId,
          },
        });
      }
    }

    await tx.match.update({
      where: { id: match.id },
      data: {
        status: "LIVE",
        currentCycle: nextCycleNumber,
        currentInnings: nextInningsNumber,
        lastSeq: nextSeq,
      },
    });

    const payload = {
      type: "ball",
      seq: nextSeq,
      ballId: ball.id,
      matchId: match.id,
      cycleNumber: cycle.cycleNumber,
      innings: outcome.inningsNumber,
      over: outcome.overNumber,
      delivery: outcome.deliveryNumber,
      legalBallIndex: outcome.legalBallIndex,
      isLegal: outcome.isLegal,
      runs: delivery.batterRuns,
      extras: delivery.extras,
      extrasType: delivery.extrasType,
      totalRuns: outcome.totalRuns,
      isWicket: delivery.isWicket,
      dismissalType: delivery.dismissalType,
      batter: delivery.batter,
      nonStriker: delivery.nonStriker,
      bowler: delivery.bowler,
      postRuns: outcome.postRuns,
      postWickets: outcome.postWickets,
      postLegalBalls: outcome.postLegalBalls,
      overs: outcome.oversFormatted,
      runRate: outcome.runRate,
      description: outcome.description,
      eventTimestamp: ball.eventTimestamp.toISOString(),
    };

    await tx.outboxEvent.create({
      data: {
        eventType: "ball",
        matchId: match.id,
        seq: nextSeq,
        payload,
      },
    });

    return payload;
  });

  if (ballEvent) {
    logger.info(
      {
        matchId,
        seq: ballEvent.seq,
        overs: ballEvent.overs,
        durationMs: Date.now() - startedAt,
      },
      "Simulator persisted delivery"
    );
  }
}

const lastTick = new Map<string, number>();
let timer: NodeJS.Timeout | null = null;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const active = await prisma.simulationState.findMany({ where: { running: true } });
    const now = Date.now();
    for (const state of active) {
      const prev = lastTick.get(state.matchId) ?? 0;
      if (now - prev < state.intervalMs) continue;
      lastTick.set(state.matchId, now);
      await stepMatch(state.matchId);
    }
  } catch (err) {
    logger.error(
      { errorCategory: "SIMULATOR_TICK", err: err instanceof Error ? err.message : String(err) },
      "Simulator tick failed"
    );
  } finally {
    running = false;
  }
}

async function main() {
  await redis.connect();
  timer = setInterval(() => void tick(), env.SIMULATOR_POLL_MS);
  logger.info({ pollMs: env.SIMULATOR_POLL_MS }, "Krikbuzz simulator service started");

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down simulator");
    if (timer) clearInterval(timer);
    await Promise.allSettled([redis.quit(), disconnectDatabase()]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal(
    { errorCategory: "BOOTSTRAP", err: err instanceof Error ? err.message : String(err) },
    "Simulator bootstrap failed"
  );
  process.exit(1);
});
