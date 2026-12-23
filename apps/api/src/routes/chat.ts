import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { CreateChatSchema, type ChatMessageDTO } from "@krikbuzz/shared";
import { moderateChatMessage } from "../ai/moderation.js";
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

    const matchExists = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!matchExists) {
      throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
    }

    // M5: Rolling 10-second window of max 5 messages per user via Redis Sorted Set
    const rate = await checkRollingRateLimit({
      key: `ratelimit:chat:${matchId}:${req.user!.id}`,
      limit: 5,
      windowMs: 10_000,
    });

    if (!rate.allowed) {
      res.setHeader("Retry-After", String(Math.ceil(rate.retryAfterMs / 1000)));
      throw new HttpError(
        429,
        "Rate limit exceeded: maximum 5 messages per 10 seconds",
        "RATE_LIMITED",
        { retryAfterMs: rate.retryAfterMs }
      );
    }

    // M5: AI + baseline moderation blocks abusive messages with HTTP 422
    const moderation = await moderateChatMessage(input.text);
    if (!moderation.allowed) {
      throw new HttpError(
        422,
        moderation.reason ?? "Message blocked by moderation",
        "MODERATION_BLOCKED",
        { provider: moderation.provider }
      );
    }

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          matchId,
          userId: req.user!.id,
          userName: req.user!.name,
          text: input.text,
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
