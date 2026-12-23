import { Router } from "express";
import { z } from "zod";
import { PushSubscriptionSchema } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { optionalAuth } from "../middleware/auth.js";
import { isPushConfigured } from "../services/pushService.js";

export const pushRouter = Router();

const UnsubscribeSchema = z.object({
  matchId: z.string().min(1).max(100),
  endpoint: z.string().url(),
});

pushRouter.get("/push/public-key", (_req, res) => {
  res.status(200).json({
    configured: isPushConfigured(),
    publicKey: env.VAPID_PUBLIC_KEY || null,
  });
});

pushRouter.post("/push/subscribe", optionalAuth, async (req, res, next) => {
  try {
    const input = PushSubscriptionSchema.parse(req.body);
    const saved = await prisma.pushSubscription.upsert({
      where: {
        matchId_endpoint: {
          matchId: input.matchId,
          endpoint: input.endpoint,
        },
      },
      create: {
        matchId: input.matchId,
        userId: req.user?.id ?? null,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
      },
      update: {
        userId: req.user?.id ?? null,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
      },
    });
    res.status(201).json({ subscribed: true, id: saved.id });
  } catch (err) {
    next(err);
  }
});

pushRouter.delete("/push/unsubscribe", optionalAuth, async (req, res, next) => {
  try {
    const input = UnsubscribeSchema.parse(req.body);
    await prisma.pushSubscription.deleteMany({
      where: {
        matchId: input.matchId,
        endpoint: input.endpoint,
      },
    });
    res.status(200).json({ subscribed: false });
  } catch (err) {
    next(err);
  }
});
