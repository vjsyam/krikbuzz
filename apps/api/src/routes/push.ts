import { Router } from "express";
import { PushSubscriptionSchema } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { optionalAuth } from "../middleware/auth.js";
import { isPushConfigured } from "../services/pushService.js";

export const pushRouter = Router();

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
