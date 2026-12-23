import type { Prisma, PredictionBucket as PrismaPredictionBucket } from "@prisma/client";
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

export function toMatchDTO(match: {
  id: string;
  slug: string;
  title: string;
  teamA: string;
  teamB: string;
  venue: string;
  oversLimit: number;
  status: "SCHEDULED" | "LIVE" | "INNINGS_BREAK" | "COMPLETED";
  currentInnings: number;
  currentOver: number;
  currentLegalBall: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  target: number | null;
  nextSeq: number;
  updatedAt: Date;
}): MatchDTO {
  return {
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
  matchId: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType?: string | null;
  batter: string;
  bowler: string;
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
  matchId: string
): Promise<LeaderboardEntryDTO[]> {
  const rows = await client.leaderboardEntry.findMany({
    where: { matchId },
    include: { user: { select: { name: true } } },
    orderBy: [
      { points: "desc" },
      { correctCount: "desc" },
      { adjacentCount: "desc" },
      { totalPredictions: "asc" },
      { updatedAt: "asc" },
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
      row.totalPredictions > 0
        ? Number(((row.correctCount / row.totalPredictions) * 100).toFixed(1))
        : 0,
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
export async function recordBall(params: RecordBallParams): Promise<RecordBallResult> {
  return prisma.$transaction(async (tx) => {
    // Row-level lock on Match guarantees strictly monotonic sequence numbers across API instances
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string;
        slug: string;
        title: string;
        teamA: string;
        teamB: string;
        venue: string;
        oversLimit: number;
        status: "SCHEDULED" | "LIVE" | "INNINGS_BREAK" | "COMPLETED";
        currentInnings: number;
        currentOver: number;
        currentLegalBall: number;
        totalRuns: number;
        totalWickets: number;
        legalBalls: number;
        target: number | null;
        nextSeq: number;
      }>
    >`SELECT * FROM "Match" WHERE "id" = ${params.matchId} FOR UPDATE`;

    const match = lockedRows[0];
    if (!match) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    if (match.status === "COMPLETED") {
      throw new HttpError(409, "Match is already completed", "MATCH_COMPLETED");
    }

    const stats = computeNextBallStats(
      {
        innings: match.currentInnings,
        totalRuns: match.totalRuns,
        totalWickets: match.totalWickets,
        legalBalls: match.legalBalls,
        oversLimit: match.oversLimit,
      },
      {
        runs: params.runs,
        extras: params.extras,
        extraType: params.extraType,
        isWicket: params.isWicket,
      }
    );

    const seq = match.nextSeq;

    // Atomically lock predictions for the over as soon as the over starts
    let lockedPredictionCount = 0;
    if (stats.isFirstBallOfOver) {
      const lockRes = await tx.prediction.updateMany({
        where: {
          matchId: match.id,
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

    // Write transactional outbox event for immediate Redis Pub/Sub broadcast
    await tx.outboxEvent.create({
      data: {
        matchId: match.id,
        eventType: "ball",
        payload: ballDto as unknown as Prisma.InputJsonValue,
      },
    });

    // Settle predictions when an over completes (or innings finishes mid-over)
    let settledPredictionCount = 0;
    let leaderboard: LeaderboardEntryDTO[] | null = null;
    if (stats.overCompleted || stats.inningsCompleted) {
      const overBalls = await tx.ball.findMany({
        where: {
          matchId: match.id,
          innings: stats.innings,
          over: stats.over,
        },
        select: { runs: true, extras: true },
      });
      const runsInOver = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);

      const pendingPredictions = await tx.prediction.findMany({
        where: {
          matchId: match.id,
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
            matchId_userId: { matchId: match.id, userId: pred.userId },
          },
          create: {
            matchId: match.id,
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
        leaderboard = await fetchLeaderboard(tx, match.id);
        await tx.outboxEvent.create({
          data: {
            matchId: match.id,
            eventType: "leaderboard",
            payload: {
              type: "leaderboard",
              matchId: match.id,
              entries: leaderboard,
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
    } else if (match.target !== null && stats.innings === 2 && stats.totalRuns >= match.target) {
      nextStatus = "COMPLETED";
    }

    const updatedMatch = await tx.match.update({
      where: { id: match.id },
      data: {
        status: nextStatus,
        currentInnings: nextInnings,
        currentOver: Math.floor(nextLegalBalls / 6) + 1,
        currentLegalBall: nextLegalBalls % 6,
        totalRuns: nextTotalRuns,
        totalWickets: nextTotalWickets,
        legalBalls: nextLegalBalls,
        target: nextTarget,
        nextSeq: seq + 1,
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
