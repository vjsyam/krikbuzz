"use client";

import { WifiOff } from "lucide-react";

export function OfflineBanner({ savedAt }: { savedAt: string | null }) {
  return (
    <div
      className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-900 dark:text-amber-200"
      role="status"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1.5">
        <WifiOff className="h-3.5 w-3.5" />
        Offline mode — showing last cached scorecard
        {savedAt ? ` (saved ${new Date(savedAt).toLocaleTimeString()})` : ""}. Live updates resume
        automatically on reconnect.
      </span>
    </div>
  );
}
