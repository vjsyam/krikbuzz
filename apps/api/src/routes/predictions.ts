import { Router } from "express";
import { CreatePredictionSchema } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { fetchLeaderboard } from "../services/matchService.js";
import { submitPrediction } from "../services/predictionService.js";

export const predictionsRouter = Router();

predictionsRouter.post("/matches/:id/predictions", requireAuth, async (req, res, next) => {
  try {
    const input = CreatePredictionSchema.parse(req.body);
    const prediction = await submitPrediction({
      matchId: String(req.params.id),
      userId: req.user!.id,
      cycle: input.cycle,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

predictionsRouter.get("/matches/:id/predictions/me", requireAuth, async (req, res, next) => {
  try {
    const active = await prisma.match.findUnique({ where: { id: String(req.params.id) } });
    if (!active) throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    const rows = await prisma.prediction.findMany({
      where: { cycle: active.cycle, matchId: String(req.params.id), userId: req.user!.id },
      orderBy: [{ innings: "desc" }, { over: "desc" }],
      take: 30,
    });

    const bucketMap: Record<string, "0-5" | "6-10" | "11+"> = {
      LOW: "0-5",
      MEDIUM: "6-10",
      HIGH: "11+",
    };

    res.status(200).json({
      predictions: rows.map((r) => ({
        id: r.id,
        cycle: r.cycle,
        innings: r.innings,
        over: r.over,
        bucket: bucketMap[r.bucket] ?? "0-5",
        status: r.status,
        pointsAwarded: r.pointsAwarded,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

predictionsRouter.get("/matches/:id/leaderboard", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const exists = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, cycle: true },
    });
    if (!exists) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    const entries = await fetchLeaderboard(prisma, matchId, exists.cycle);
    res.status(200).json({ matchId, cycle: exists.cycle, leaderboard: entries });
  } catch (err) {
    next(err);
  }
});
