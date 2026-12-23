import type { PredictionBucket } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { BUCKET_TO_PRISMA } from "./matchService.js";

/**
 * Synchronizes on the same Match row lock (`FOR UPDATE`) used by the delivery pipeline
 * so a prediction can never be accepted concurrently after the first delivery attempt.
 */
export async function submitPrediction(params: {
  matchId: string;
  userId: string;
  cycle?: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string;
        oversLimit: number;
        currentInnings: number;
        currentOver: number;
        currentLegalBall: number;
        status: string;
        cycle: number;
      }>
    >`SELECT "id","cycle", "oversLimit", "currentInnings", "currentOver", "currentLegalBall", "status" FROM "Match" WHERE "id" = ${params.matchId} FOR UPDATE`;

    const match = lockedRows[0];
    if (!match) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    if (params.cycle !== undefined && params.cycle !== match.cycle)
      throw new HttpError(409, "New match cycle started", "STALE_CYCLE");
    if (match.status === "COMPLETED") {
      throw new HttpError(409, "Match is already completed", "MATCH_COMPLETED");
    }

    if (params.over < 1 || params.over > match.oversLimit) {
      throw new HttpError(
        400,
        `Over must be between 1 and ${match.oversLimit} (1-based indexing)`,
        "INVALID_OVER",
      );
    }

    if (params.innings !== match.currentInnings) {
      throw new HttpError(
        409,
        `Predictions are only accepted for the active innings (${match.currentInnings})`,
        "INACTIVE_INNINGS",
      );
    }

    // Check if any delivery attempt (including a wide or no-ball) already exists for this over
    const existingDeliveryCount = await tx.ball.count({
      where: {
        matchId: params.matchId,
        cycle: match.cycle,
        innings: params.innings,
        over: params.over,
      },
    });

    const overHasStarted =
      existingDeliveryCount > 0 ||
      params.over < match.currentOver ||
      (params.over === match.currentOver && match.currentLegalBall > 0);

    if (overHasStarted) {
      throw new HttpError(
        409,
        "Predictions for this over are locked because the over has started",
        "OVER_LOCKED",
      );
    }

    const existing = await tx.prediction.findUnique({
      where: {
        matchId_cycle_userId_innings_over: {
          matchId: params.matchId,
          cycle: match.cycle,
          userId: params.userId,
          innings: params.innings,
          over: params.over,
        },
      },
    });

    if (existing) {
      throw new HttpError(
        409,
        existing.status === "OPEN"
          ? "You have already submitted a prediction for this over"
          : "Prediction is already locked",
        existing.status === "OPEN" ? "DUPLICATE_PREDICTION" : "PREDICTION_LOCKED",
      );
    }

    const created = await tx.prediction.create({
      data: {
        matchId: params.matchId,
        cycle: match.cycle,
        userId: params.userId,
        innings: params.innings,
        over: params.over,
        bucket: BUCKET_TO_PRISMA[params.bucket],
        status: "OPEN",
      },
    });

    return {
      id: created.id,
      matchId: created.matchId,
      cycle: created.cycle,
      userId: created.userId,
      innings: created.innings,
      over: created.over,
      bucket: params.bucket,
      status: created.status,
      pointsAwarded: created.pointsAwarded,
      createdAt: created.createdAt.toISOString(),
    };
  });
}
