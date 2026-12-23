import webpush from "web-push";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";

let pushConfigured = false;

if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT,
      env.VAPID_PUBLIC_KEY.trim(),
      env.VAPID_PRIVATE_KEY.trim()
    );
    pushConfigured = true;
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "Invalid VAPID keys; Web Push disabled until valid keys are configured"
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
    url: `/?matchId=${encodeURIComponent(params.matchId)}`,
  });

  let sent = 0;
  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        } else {
          logger.warn(
            { err: err instanceof Error ? err.message : String(err), subId: sub.id },
            "Web push delivery failed"
          );
        }
      }
    })
  );

  return sent;
}
