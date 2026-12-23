import { Router } from "express";
import type { Match, Prisma } from "@prisma/client";
import { SimulateSchema } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { toMatchDTO } from "../services/matchService.js";
import { flushOutboxBatch } from "../services/outboxService.js";
import { simulateSingleBall } from "../services/simulatorService.js";

export const simulateRouter = Router();

simulateRouter.post("/matches/:id/simulate", requireAdmin, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const input = SimulateSchema.parse(req.body ?? {});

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

    if (input.action === "new_cycle") {
      const updated = await prisma.$transaction(async (tx) => {
        const [existing] = await tx.$queryRaw<Match[]>`
          SELECT * FROM "Match" WHERE "id" = ${matchId} FOR UPDATE`;
        if (!existing) throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");

        await tx.matchCycle.upsert({
          where: { matchId_cycle: { matchId: existing.id, cycle: existing.cycle } },
          create: {
            matchId: existing.id,
            cycle: existing.cycle,
            score: toMatchDTO(existing) as unknown as Prisma.InputJsonValue,
          },
          update: {},
        });

        await tx.prediction.updateMany({
          where: {
            matchId: existing.id,
            cycle: existing.cycle,
            status: { in: ["OPEN", "LOCKED"] },
          },
          data: { status: "VOID", settledAt: new Date() },
        });

        const next = await tx.match.update({
          where: { id: existing.id },
          data: {
            cycle: { increment: 1 },
            cycleStart: existing.nextSeq,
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

        await tx.simulationState.upsert({
          where: { matchId: existing.id },
          create: {
            matchId: existing.id,
            running: true,
            intervalMs: Math.min(input.intervalMs, matchId === "demo" ? 2500 : input.intervalMs),
            updatedBy: req.user!.id,
          },
          update: {
            running: true,
            targetBalls: null,
            updatedBy: req.user!.id,
          },
        });

        await tx.outboxEvent.create({
          data: {
            matchId: existing.id,
            eventType: "match_cycle_started",
            payload: { type: "match_cycle_started", matchId: existing.id, cycle: next.cycle },
          },
        });

        return next;
      });
      void flushOutboxBatch();
      res.status(200).json({
        status: "new_cycle_started",
        matchId: updated.id,
        cycle: updated.cycle,
        nextSeq: updated.nextSeq,
        match: toMatchDTO(updated),
      });
      return;
    }

    const running = input.action === "start";
    if (matchId === "demo" && (!running || input.balls || input.intervalMs > 2500)) {
      throw new HttpError(
        409,
        "The continuous demo cannot be paused or limited. Use an extra simulation.",
        "CONTINUOUS_DEMO",
      );
    }
    const match = await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<Array<{ status: string; nextSeq: number }>>`
        SELECT "status", "nextSeq" FROM "Match" WHERE "id" = ${matchId} FOR UPDATE`;
      if (!row) throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
      if (row.status === "COMPLETED" && running && !matchId.startsWith("sim-") && matchId !== "demo") {
        throw new HttpError(409, "Match is already completed", "MATCH_COMPLETED");
      }
      const changes = {
        running,
        updatedBy: req.user!.id,
        targetBalls: running ? (input.balls ?? null) : null,
      };
      await tx.simulationState.upsert({
        where: { matchId },
        create: { matchId, intervalMs: input.intervalMs, ...changes },
        update: running ? { ...changes, intervalMs: input.intervalMs } : changes,
      });
      return row;
    });
    if (!running) {
      res.json({ status: "stopped", matchId });
      return;
    }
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
