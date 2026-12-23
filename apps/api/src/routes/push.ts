import { Router } from "express";
import { z } from "zod";
import { PushSubscriptionSchema } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { optionalAuth, requireAdmin } from "../middleware/auth.js";
import { isPushConfigured, sendTestPushNotification, supportedPush } from "../services/pushService.js";
const endpoint = z.string().url().max(2048).refine(supportedPush);
export const pushRouter = Router();
const installation = z.string().uuid();
const UnsubscribeSchema = z.object({
  matchId: z.string().min(1).max(100),
  endpoint,
  installation,
});

pushRouter.get("/push/public-key", (_req, res) => {
  res.status(200).json({
    configured: isPushConfigured(),
    publicKey: env.VAPID_PUBLIC_KEY || null,
  });
});

pushRouter.post("/push/subscribe", optionalAuth, async (req, res, next) => {
  try {
    const input = PushSubscriptionSchema.extend({
      installation,
      endpoint,
      keys: z.object({
        p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/),
        auth: z.string().regex(/^[A-Za-z0-9_-]{22}(?:==)?$/),
      }),
    }).parse(req.body);
    const { matchId, endpoint: address, installation: owner, keys } = input;
    const where = { matchId, endpoint: address };
    const saved = await prisma.$transaction(async (tx) => {
      if (!(await tx.match.findUnique({ where: { id: matchId } }))) return "missing";
      const row = await tx.pushSubscription.upsert({
        where: { matchId_endpoint: where },
        create: { ...where, ...keys, owner, userId: req.user?.id },
        update: {},
      });
      if (
        row.owner !== owner &&
        !(row.owner === null && row.auth === keys.auth && row.p256dh === keys.p256dh)
      )
        return "conflict";
      return tx.pushSubscription.update({
        where: { id: row.id },
        data: { owner, ...keys, userId: req.user?.id ?? null },
      });
    });
    if (saved === "missing" || saved === "conflict") {
      res.status(saved === "missing" ? 404 : 409).json({ error: "Subscription unavailable" });
      return;
    }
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
        owner: input.installation,
      },
    });
    res.status(200).json({ subscribed: false });
  } catch (err) {
    next(err);
  }
});

pushRouter.post("/push/test", requireAdmin, async (req, res, next) => {
  try {
    const { matchId } = z.object({ matchId: z.string().min(1).max(100).default("demo") }).parse(req.body ?? {});
    const report = await sendTestPushNotification(matchId);
    res.status(200).json(report);
  } catch (err) {
    next(err);
  }
});
