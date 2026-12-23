import { fixtures } from "./fixtures.js";
import { generateDelivery, nextPair } from "./delivery.js";
import type { Match, Prisma, PredictionBucket as PrismaPredictionBucket } from "@prisma/client";
import {
  calculateRunRate,
  computeNextBallStats,
  formatOvers,
  scorePrediction,
  type BallDTO,
  type ExtraType,
  type LeaderboardEntryDTO,
  type MatchDTO,
  type PredictionBucket,
} from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";

const PRISMA_TO_BUCKET: Record<PrismaPredictionBucket, PredictionBucket> = {
  LOW: "0-5",
  MEDIUM: "6-10",
  HIGH: "11+",
};

export const BUCKET_TO_PRISMA: Record<PredictionBucket, PrismaPredictionBucket> = {
  "0-5": "LOW",
  "6-10": "MEDIUM",
  "11+": "HIGH",
};

export function toMatchDTO(match: Match): MatchDTO {
  return {
    cycle: match.cycle,
    cycleStart: match.cycleStart,
    striker: match.striker,
    partner: match.partner,
    freeHit: match.freeHit,
    squads: match.squads as string[][] | undefined,
    id: match.id,
    slug: match.slug,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    venue: match.venue,
    oversLimit: match.oversLimit,
    status: match.status,
    currentInnings: match.currentInnings,
    currentOver: match.currentOver,
    currentLegalBall: match.currentLegalBall,
    totalRuns: match.totalRuns,
    totalWickets: match.totalWickets,
    legalBalls: match.legalBalls,
    overs: formatOvers(match.legalBalls),
    runRate: calculateRunRate(match.totalRuns, match.legalBalls),
    target: match.target,
    nextSeq: match.nextSeq,
    updatedAt: match.updatedAt.toISOString(),
  };
}

export function toBallDTO(ball: {
  cycle: number;
  nonStriker: string | null;
  freeHit: boolean;
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  batter: string;
  bowler: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  commentary: string | null;
  createdAt: Date;
}): BallDTO {
  return {
    type: "ball",
    cycle: ball.cycle,
    nonStriker: ball.nonStriker,
    freeHit: ball.freeHit,
    id: ball.id,
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    isLegal: ball.isLegal,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    batter: ball.batter,
    bowler: ball.bowler,
    totalRuns: ball.totalRuns,
    totalWickets: ball.totalWickets,
    legalBalls: ball.legalBalls,
    overs: formatOvers(ball.legalBalls),
    runRate: calculateRunRate(ball.totalRuns, ball.legalBalls),
    commentary: ball.commentary,
    createdAt: ball.createdAt.toISOString(),
  };
}

export interface RecordBallParams {
  scheduled?: boolean;
  matchId: string;
}

export interface RecordBallResult {
  ball: BallDTO;
  match: MatchDTO;
  lockedPredictionCount: number;
  settledPredictionCount: number;
  overCompleted: boolean;
  inningsCompleted: boolean;
  leaderboard: LeaderboardEntryDTO[] | null;
}

/**
 * Fetches leaderboard inside or outside a transaction.
 */
export async function fetchLeaderboard(
  client: Prisma.TransactionClient | typeof prisma,
  matchId: string,
  cycle: number,
): Promise<LeaderboardEntryDTO[]> {
  const rows = await client.leaderboardEntry.findMany({
    where: { matchId, cycle },
    include: { user: { select: { name: true } } },
    orderBy: [
      { points: "desc" },
      { correctCount: "desc" },
      { adjacentCount: "desc" },
      { totalPredictions: "asc" },
      { updatedAt: "asc" },
      { userId: "asc" },
    ],
    take: 50,
  });

  return rows.map((row, idx) => ({
    userId: row.userId,
    userName: row.user.name,
    points: row.points,
    correctCount: row.correctCount,
    adjacentCount: row.adjacentCount,
    totalPredictions: row.totalPredictions,
    accuracy:
      row.totalPredictions > 0 ? Number(((row.correctCount / row.totalPredictions) * 100).toFixed(1)) : 0,
    rank: idx + 1,
  }));
}

/**
 * Persists a delivery atomically inside a PostgreSQL transaction:
 * 1. Locks the Match row (FOR UPDATE) to prevent concurrent seq races.
 * 2. Computes deterministic cricket totals (wides/no-balls do not consume legal balls).
 * 3. Locks OPEN predictions when an over starts.
 * 4. Inserts the Ball with strictly increasing seq + OutboxEvent for WS fan-out.
 * 5. Settles LOCKED predictions when an over ends and updates LeaderboardEntry + OutboxEvent.
 *
 * ZERO AI calls occur inside this transaction.
 */
export async function recordBall(input: RecordBallParams): Promise<RecordBallResult | null> {
  return prisma.$transaction(async (tx) => {
    // Row-level lock on Match guarantees strictly monotonic sequence numbers across API instances
    const [stored] = await tx.$queryRaw<
      Match[]
    >`SELECT * FROM "Match" WHERE "id" = ${input.matchId} FOR UPDATE`;
    if (!stored) throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    let match = stored;
    // Lock the scheduler cursor in the same transaction as the delivery. Both
    // gateways can poll, but only one can consume a due tick and its ball budget.
    const [state] = await tx.$queryRaw<Array<{ running: boolean; due: boolean; targetBalls: number | null }>>`
      SELECT "running", "targetBalls",
        "updatedAt" + "intervalMs" * interval '1 millisecond' <= (clock_timestamp() AT TIME ZONE 'UTC') AS due
      FROM "SimulationState" WHERE "matchId" = ${match.id} FOR UPDATE`;
    if (input.scheduled && (!state?.running || !state.due)) return null;
    if (match.status === "COMPLETED") {
      const fixture = fixtures.find((f) => f.id === match.id);
      if (!fixture) return null;
      await tx.matchCycle.upsert({
        where: { matchId_cycle: { matchId: match.id, cycle: match.cycle } },
        create: {
          matchId: match.id,
          cycle: match.cycle,
          score: toMatchDTO(match) as unknown as Prisma.InputJsonValue,
        },
        update: {},
      });
      match = await tx.match.update({
        where: { id: match.id },
        data: {
          ...fixture,
          cycle: { increment: 1 },
          cycleStart: match.nextSeq,
          currentInnings: 1,
          currentOver: 1,
          currentLegalBall: 0,
          totalRuns: 0,
          totalWickets: 0,
          legalBalls: 0,
          target: null,
          status: "LIVE",
          striker: 0,
          partner: 1,
          freeHit: false,
        },
      });
      await tx.outboxEvent.create({
        data: {
          matchId: match.id,
          eventType: "match_cycle_started",
          payload: { type: "match_cycle_started", matchId: match.id, cycle: match.cycle },
        },
      });
    }
    const params = { ...input, ...generateDelivery(match) };

    const stats = computeNextBallStats(
      {
        innings: match.currentInnings,
        totalRuns: match.totalRuns,
        totalWickets: match.totalWickets,
        legalBalls: match.legalBalls,
        oversLimit: match.oversLimit,
        target: match.target,
      },
      {
        runs: params.runs,
        extras: params.extras,
        extraType: params.extraType,
        isWicket: params.isWicket,
      },
    );

    const seq = match.nextSeq;

    // Atomically lock predictions for the over as soon as the over starts
    let lockedPredictionCount = 0;
    if (stats.isFirstBallOfOver) {
      const lockRes = await tx.prediction.updateMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: stats.innings,
          over: stats.over,
          status: "OPEN",
        },
        data: { status: "LOCKED" },
      });
      lockedPredictionCount = lockRes.count;

      if (lockedPredictionCount > 0) {
        await tx.outboxEvent.create({
          data: {
            matchId: match.id,
            eventType: "prediction_lock",
            payload: {
              type: "prediction_lock",
              matchId: match.id,
              cycle: match.cycle,
              innings: stats.innings,
              over: stats.over,
              lockedCount: lockedPredictionCount,
            },
          },
        });
      }
    }

    const createdBall = await tx.ball.create({
      data: {
        matchId: match.id,
        seq,
        cycle: match.cycle,
        freeHit: match.freeHit,
        nonStriker: params.nonStriker,
        innings: stats.innings,
        over: stats.over,
        ballInOver: stats.ballInOver,
        isLegal: stats.isLegal,
        runs: params.runs,
        extras: params.extras,
        extraType: params.extraType,
        isWicket: params.isWicket,
        wicketType: params.isWicket ? (params.wicketType ?? "caught") : null,
        batter: params.batter,
        bowler: params.bowler,
        totalRuns: stats.totalRuns,
        totalWickets: stats.totalWickets,
        legalBalls: stats.legalBalls,
      },
    });

    const ballDto = toBallDTO({
      ...createdBall,
      extraType: createdBall.extraType as ExtraType,
    });

    // Incomplete overs and unplayed overs are void, including a chase that ends mid-over.
    let settledPredictionCount = 0;
    let leaderboard: LeaderboardEntryDTO[] | null = null;
    if (stats.inningsCompleted) {
      await tx.prediction.updateMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: stats.innings,
          over: { gte: stats.over + (stats.overCompleted ? 1 : 0) },
          status: { in: ["OPEN", "LOCKED"] },
        },
        data: { status: "VOID", settledAt: new Date() },
      });
    }
    if (stats.overCompleted) {
      const overBalls = await tx.ball.findMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: stats.innings,
          over: stats.over,
        },
        select: { runs: true, extras: true },
      });
      const runsInOver = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);

      await tx.overResult.create({
        data: {
          matchId: match.id,
          cycle: match.cycle,
          innings: stats.innings,
          over: stats.over,
          runs: runsInOver,
        },
      });
      const pendingPredictions = await tx.prediction.findMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: stats.innings,
          over: stats.over,
          status: { in: ["OPEN", "LOCKED"] },
        },
      });

      const now = new Date();
      for (const pred of pendingPredictions) {
        const predictedBucket = PRISMA_TO_BUCKET[pred.bucket];
        const scored = scorePrediction(predictedBucket, runsInOver);

        await tx.prediction.update({
          where: { id: pred.id },
          data: {
            status: "SETTLED",
            pointsAwarded: scored.points,
            settledAt: now,
          },
        });

        await tx.leaderboardEntry.upsert({
          where: {
            matchId_cycle_userId: { matchId: match.id, cycle: match.cycle, userId: pred.userId },
          },
          create: {
            matchId: match.id,
            cycle: match.cycle,
            userId: pred.userId,
            points: scored.points,
            correctCount: scored.outcome === "EXACT" ? 1 : 0,
            adjacentCount: scored.outcome === "ADJACENT" ? 1 : 0,
            totalPredictions: 1,
          },
          update: {
            points: { increment: scored.points },
            correctCount: { increment: scored.outcome === "EXACT" ? 1 : 0 },
            adjacentCount: { increment: scored.outcome === "ADJACENT" ? 1 : 0 },
            totalPredictions: { increment: 1 },
          },
        });
        settledPredictionCount += 1;
      }

      if (settledPredictionCount > 0) {
        leaderboard = await fetchLeaderboard(tx, match.id, match.cycle);
        await tx.outboxEvent.create({
          data: {
            matchId: match.id,
            eventType: "leaderboard",
            payload: {
              type: "leaderboard",
              matchId: match.id,
              entries: leaderboard,
              cycle: match.cycle,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      }
    }

    // Advance match state
    let nextStatus: "SCHEDULED" | "LIVE" | "INNINGS_BREAK" | "COMPLETED" = "LIVE";
    let nextInnings = stats.innings;
    let nextLegalBalls = stats.legalBalls;
    let nextTotalRuns = stats.totalRuns;
    let nextTotalWickets = stats.totalWickets;
    let nextTarget = match.target;

    if (stats.inningsCompleted) {
      if (stats.innings === 1) {
        nextStatus = "LIVE";
        nextInnings = 2;
        nextTarget = stats.totalRuns + 1;
        nextLegalBalls = 0;
        nextTotalRuns = 0;
        nextTotalWickets = 0;
      } else {
        nextStatus = "COMPLETED";
      }
    }

    const updatedMatch = await tx.match.update({
      where: { id: match.id },
      data: {
        ...nextPair(match, params, stats.overCompleted, stats.inningsCompleted),
        status: nextStatus,
        currentInnings: nextInnings,
        currentOver: Math.min(match.oversLimit, Math.floor(nextLegalBalls / 6) + 1),
        currentLegalBall: nextLegalBalls % 6,
        totalRuns: nextTotalRuns,
        totalWickets: nextTotalWickets,
        legalBalls: nextLegalBalls,
        target: nextTarget,
        nextSeq: seq + 1,
      },
    });

    const exhausted = params.scheduled && state?.targetBalls === 1;
    const running = Boolean(
      state?.running && !exhausted && (nextStatus !== "COMPLETED" || fixtures.some((f) => f.id === match.id)),
    );
    if (state && (params.scheduled || nextStatus === "COMPLETED")) {
      await tx.simulationState.update({
        where: { matchId: match.id },
        data: {
          running,
          updatedAt: new Date(),
          targetBalls: running && state.targetBalls !== null ? state.targetBalls - 1 : null,
        },
      });
    }
    ballDto.matchSnapshot = { ...toMatchDTO(updatedMatch), simulationRunning: running };
    await tx.outboxEvent.create({
      data: {
        matchId: match.id,
        eventType: "ball",
        payload: ballDto as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.outboxEvent.create({
      data: {
        matchId: match.id,
        eventType: "delivery_jobs",
        payload: { ballId: createdBall.id, inningsCompleted: stats.inningsCompleted },
      },
    });
    return {
      ball: ballDto,
      match: toMatchDTO(updatedMatch),
      lockedPredictionCount,
      settledPredictionCount,
      overCompleted: stats.overCompleted,
      inningsCompleted: stats.inningsCompleted,
      leaderboard,
    };
  });
}
