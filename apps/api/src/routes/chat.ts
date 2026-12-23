import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { CreateChatSchema, type ChatMessageDTO } from "@krikbuzz/shared";
import { containsHtml, moderateChatMessage, normalizeChatText } from "../ai/moderation.js";
import { prisma } from "../lib/prisma.js";
import { checkRollingRateLimit } from "../lib/rateLimit.js";
import { requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { flushOutboxBatch } from "../services/outboxService.js";

export const chatRouter = Router();

chatRouter.post("/matches/:id/chat", requireAuth, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const input = CreateChatSchema.parse(req.body);
    const normalizedText = normalizeChatText(input.text);

    if (normalizedText.length === 0) {
      throw new HttpError(400, "Message cannot be empty", "EMPTY_MESSAGE");
    }
    if (normalizedText.length > 300) {
      throw new HttpError(400, "Message cannot exceed 300 characters", "MESSAGE_TOO_LONG");
    }
    if (containsHtml(input.text) || containsHtml(normalizedText)) {
      throw new HttpError(400, "HTML tags are not allowed in chat messages", "HTML_NOT_ALLOWED");
    }

    const matchExists = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!matchExists) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    // Rolling 10s window / 5 attempts per authenticated user (Redis Lua atomic)
    // Runs BEFORE moderation so blocked/moderated attempts count toward the limit.
    const rate = await checkRollingRateLimit({
      key: `ratelimit:chat:${req.user!.id}`,
      limit: 5,
      windowMs: 10_000,
    });

    if (!rate.allowed) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil(rate.retryAfterMs / 1000))));
      throw new HttpError(429, "Rate limit exceeded: maximum 5 messages per 10 seconds", "RATE_LIMITED", {
        retryAfterMs: rate.retryAfterMs,
      });
    }

    // Layered moderation (fail closed with 503 if configured AI provider is unavailable)
    const moderation = await moderateChatMessage(normalizedText);
    if (moderation.provider === "rule-baseline" && moderation.allowed) {
      throw new HttpError(503, "AI moderation is not configured", "MODERATION_UNAVAILABLE");
    }
    if (moderation.unavailable) {
      throw new HttpError(
        503,
        moderation.reason ?? "Moderation service temporarily unavailable",
        "MODERATION_UNAVAILABLE",
      );
    }
    if (!moderation.allowed) {
      throw new HttpError(422, moderation.reason ?? "Message blocked by moderation", "MODERATION_BLOCKED", {
        category: moderation.category,
        provider: moderation.provider,
      });
    }

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          matchId,
          userId: req.user!.id,
          userName: req.user!.name,
          text: normalizedText,
          moderationStatus: "ALLOWED",
        },
      });

      const dto: ChatMessageDTO = {
        id: created.id,
        matchId: created.matchId,
        userId: created.userId,
        userName: created.userName,
        text: created.text,
        createdAt: created.createdAt.toISOString(),
      };

      await tx.outboxEvent.create({
        data: {
          matchId,
          eventType: "chat",
          payload: {
            type: "chat",
            matchId,
            message: dto,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return dto;
    });

    void flushOutboxBatch();
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});
