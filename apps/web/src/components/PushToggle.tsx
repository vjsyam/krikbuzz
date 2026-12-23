"use client";

import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { apiFetch } from "@/lib/api";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushToggle({ matchId }: { matchId: string }) {
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const handleToggle = async () => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setHint("Push notifications are not supported in this browser");
      return;
    }

    setBusy(true);
    setHint(null);
    try {
      const keyRes = await apiFetch<{ configured: boolean; publicKey: string | null }>(
        "/api/push/public-key"
      );
      if (!keyRes.configured || !keyRes.publicKey) {
        setHint("Push server keys (VAPID) are not configured");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setHint("Notification permission denied");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey) as BufferSource,
      });

      const json = subscription.toJSON();
      await apiFetch("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify({
          matchId,
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys?.p256dh,
            auth: json.keys?.auth,
          },
        }),
      });

      setSubscribed(true);
      setHint("Wicket alerts enabled");
    } catch {
      setHint("Could not subscribe to wicket alerts");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleToggle}
      title={hint ?? (subscribed ? "Wicket alerts enabled" : "Enable wicket push alerts")}
      aria-label={subscribed ? "Wicket alerts enabled" : "Enable wicket push alerts"}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--kb-accent)] ${
        subscribed
          ? "border-[var(--kb-accent)]/40 bg-[var(--kb-accent)]/15 text-[var(--kb-accent)]"
          : "border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
      }`}
    >
      {subscribed ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
      <span className="hidden md:inline">{subscribed ? "Alerts on" : "Wicket alerts"}</span>
    </button>
  );
}
