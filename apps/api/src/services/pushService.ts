import webpush from "web-push";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";

export function supportedPush(url: string) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return (
    u.protocol === "https:" &&
    !u.port &&
    !u.username &&
    !u.password &&
    /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(
      u.hostname,
    )
  );
}
let pushConfigured = false;

if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY.trim(), env.VAPID_PRIVATE_KEY.trim());
    pushConfigured = true;
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "Invalid VAPID keys; Web Push disabled until valid keys are configured",
    );
    pushConfigured = false;
  }
}

export function isPushConfigured(): boolean {
  return pushConfigured;
}

export async function sendWicketPushNotifications(params: {
  matchId: string;
  title: string;
  body: string;
  seq: number;
}): Promise<number> {
  if (!pushConfigured) {
    return 0;
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { matchId: params.matchId },
  });

  if (subscriptions.length === 0) {
    return 0;
  }

  const payload = JSON.stringify({
    type: "wicket",
    matchId: params.matchId,
    seq: params.seq,
    title: params.title,
    body: params.body,
    url: `/matches/${encodeURIComponent(params.matchId)}`,
  });

  let sent = 0;
  const attempts = await Promise.allSettled(
    subscriptions.map(async (sub) => {
      if (!supportedPush(sub.endpoint)) return;
      const key = { subscriptionId: sub.id, matchId: params.matchId, seq: params.seq };
      const where = { subscriptionId_matchId_seq: key };
      const claim = await prisma.$transaction(async (tx) => {
        const created = await tx.notificationDelivery.createMany({
          data: [{ ...key, status: "sending" }],
          skipDuplicates: true,
        });
        if (created.count) return true;
        return (
          (
            await tx.notificationDelivery.updateMany({
              where: {
                ...key,
                OR: [
                  { status: "retry" },
                  { status: "sending", updatedAt: { lt: new Date(Date.now() - 30000) } },
                ],
              },
              data: { status: "sending", attempts: { increment: 1 } },
            })
          ).count === 1
        );
      });
      if (!claim) return;
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 60, timeout: 8000 },
        );
        await prisma.notificationDelivery.update({ where, data: { status: "sent" } });
        sent += 1;
      } catch (err) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.$transaction([
            prisma.pushSubscription.deleteMany({ where: { id: sub.id } }),
            prisma.notificationDelivery.update({ where, data: { status: "expired" } }),
          ]);
        } else {
          await prisma.notificationDelivery.update({ where, data: { status: "retry" } });
          logger.warn({ statusCode }, "Web push delivery failed");
          throw new Error("Delivery failed");
        }
      }
    }),
  );

  if (attempts.some((a) => a.status === "rejected")) throw new Error("Web Push retry required");
  return sent;
}
