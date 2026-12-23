import { Router } from "express";
import { SimulateSchema } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { simulateSingleBall } from "../services/simulatorService.js";

export const simulateRouter = Router();

simulateRouter.post("/matches/:id/simulate", requireAdmin, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    if (matchId.startsWith("cb-") || matchId.startsWith("cricapi-")) {
      throw new HttpError(
        403,
        "Simulated deliveries cannot be injected into external real-world matches",
        "EXTERNAL_MATCH_IMMUTABLE"
      );
    }
    const input = SimulateSchema.parse(req.body ?? {});

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    if (input.action === "step") {
      const result = await simulateSingleBall(matchId);
      if (!result) {
        throw new HttpError(409, "Match is already completed", "MATCH_COMPLETED");
      }
      res.status(200).json({
        status: "stepped",
        ball: result.ball,
        match: result.match,
      });
      return;
    }

    if (input.action === "stop") {
      await prisma.simulationState.upsert({
        where: { matchId },
        create: {
          matchId,
          running: false,
          intervalMs: input.intervalMs,
          updatedBy: req.user!.id,
        },
        update: {
          running: false,
          updatedBy: req.user!.id,
        },
      });
      res.status(200).json({ status: "stopped", matchId });
      return;
    }

    // Start/resume simulation WITHOUT ever resetting Match.nextSeq
    await prisma.simulationState.upsert({
      where: { matchId },
      create: {
        matchId,
        running: true,
        intervalMs: input.intervalMs,
        targetBalls: input.balls ?? null,
        updatedBy: req.user!.id,
      },
      update: {
        running: true,
        intervalMs: input.intervalMs,
        targetBalls: input.balls ?? null,
        updatedBy: req.user!.id,
      },
    });

    res.status(200).json({
      status: "started",
      matchId,
      intervalMs: input.intervalMs,
      targetBalls: input.balls ?? null,
      nextSeq: match.nextSeq,
    });
  } catch (err) {
    next(err);
  }
});
