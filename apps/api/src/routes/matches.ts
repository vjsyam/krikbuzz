import { z } from "zod";
import { Router } from "express";
import type { ExtraType } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAdmin } from "../middleware/auth.js";
import { toBallDTO, toMatchDTO } from "../services/matchService.js";
import { generateAndSaveInningsSummary, getInningsSummaries } from "../services/summaryService.js";
import { getAiProvider } from "../ai/provider.js";

export const matchesRouter = Router();

matchesRouter.get("/matches", async (_req, res, next) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: { createdAt: "asc" },
      include: { simulationState: { select: { running: true } } },
    });
    res
      .status(200)
      .json({
        matches: matches.map((m) => ({
          ...toMatchDTO(m),
          simulationRunning: m.simulationState?.running ?? false,
        })),
      });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get("/matches/:id", async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: { simulationState: true },
    });
    if (!match) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }
    res.status(200).json({
      match: toMatchDTO(match),
      simulationRunning: match.simulationState?.running ?? false,
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get("/matches/:id/balls", async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const { since, cycle } = z
      .object({
        cycle: z.coerce.number().int().positive().optional(),
        since: z
          .string()
          .regex(/^\d+$/)
          .default("0")
          .transform(Number)
          .pipe(z.number().int().max(2147483647)),
      })
      .parse(req.query);

    const matchExists = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!matchExists) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    const balls = await prisma.ball.findMany({
      where: { matchId, cycle, seq: { gt: since } },
      orderBy: { seq: "asc" },
    });

    res.status(200).json({
      balls: balls.map((b) => toBallDTO({ ...b, extraType: b.extraType as ExtraType })),
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get("/matches/:id/chat", async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const messages = await prisma.chatMessage.findMany({
      where: { matchId, moderationStatus: "ALLOWED" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.status(200).json({
      messages: messages.reverse().map((m) => ({
        id: m.id,
        matchId: m.matchId,
        userId: m.userId,
        userName: m.userName,
        text: m.text,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get("/matches/:id/summary", async (req, res, next) => {
  try {
    const { cycle } = z.object({ cycle: z.coerce.number().int().positive().optional() }).parse(req.query);
    const summaries = await getInningsSummaries(req.params.id, cycle);
    res.status(200).json({
      summaries,
      aiConfigured: getAiProvider().configured,
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post("/matches/:id/summary", requireAdmin, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const { innings } = z
      .object({ innings: z.union([z.literal(1), z.literal(2)]).default(1) })
      .parse(req.body ?? {});

    if (!getAiProvider().configured) {
      throw new HttpError(
        503,
        "AI provider is not configured on this server. Set GEMINI_API_KEY or GROQ_API_KEY.",
        "AI_UNCONFIGURED",
      );
    }

    const summary = await generateAndSaveInningsSummary(matchId, innings);
    if (!summary) {
      throw new HttpError(400, "No deliveries available to summarize yet", "NO_DELIVERIES");
    }
    res.status(200).json({ summary });
  } catch (err) {
    next(err);
  }
});
