import type { PredictionBucket } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { BUCKET_TO_PRISMA } from "./matchService.js";

export async function submitPrediction(params: {
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: params.matchId } });
    if (!match) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    if (params.over > match.oversLimit) {
      throw new HttpError(
        400,
        `Over must be between 1 and ${match.oversLimit}`,
        "INVALID_OVER"
      );
    }

    // Cannot predict for an innings/over that has already started or completed
    const overHasStarted =
      params.innings < match.currentInnings ||
      (params.innings === match.currentInnings && params.over < match.currentOver) ||
      (params.innings === match.currentInnings &&
        params.over === match.currentOver &&
        match.currentLegalBall > 0);

    if (overHasStarted) {
      throw new HttpError(
        409,
        "Predictions for this over are locked because the over has started",
        "OVER_LOCKED"
      );
    }

    const existing = await tx.prediction.findUnique({
      where: {
        matchId_userId_innings_over: {
          matchId: params.matchId,
          userId: params.userId,
          innings: params.innings,
          over: params.over,
        },
      },
    });

    if (existing) {
      if (existing.status !== "OPEN") {
        throw new HttpError(409, "Prediction is already locked", "PREDICTION_LOCKED");
      }
      throw new HttpError(
        409,
        "You have already submitted a prediction for this over",
        "DUPLICATE_PREDICTION"
      );
    }

    const created = await tx.prediction.create({
      data: {
        matchId: params.matchId,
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
