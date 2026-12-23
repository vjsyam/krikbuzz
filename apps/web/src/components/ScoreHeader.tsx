"use client";

import { WifiOff, RefreshCw, AlertTriangle, Play, Square, StepForward } from "lucide-react";
import type { MatchDTO, PublicUserDTO } from "@krikbuzz/shared";
import type { WsConnectionStatus } from "@/store/useMatchStore";
import { PushToggle } from "./PushToggle";

interface ScoreHeaderProps {
  match: MatchDTO | null;
  wsStatus: WsConnectionStatus;
  reconnectingAttempt: number;
  user: PublicUserDTO | null;
  simBusy: boolean;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSimulate: (action: "start" | "stop" | "step") => void;
}

function StatusBadge({
  status,
  attempt,
}: {
  status: WsConnectionStatus;
  attempt: number;
}) {
  if (status === "live") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400"
        aria-live="polite"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-live-dot" />
        Live
      </span>
    );
  }
  if (status === "reconnecting" || status === "connecting") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-400"
        aria-live="polite"
      >
        <RefreshCw className="h-3 w-3 animate-spin" />
        {status === "connecting" ? "Connecting" : `Reconnecting (${attempt})`}
      </span>
    );
  }
  if (status === "offline") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--kb-muted)]"
        aria-live="polite"
      >
        <WifiOff className="h-3 w-3" />
        Offline
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-400"
      aria-live="polite"
    >
      <AlertTriangle className="h-3 w-3" />
      Connection Error
    </span>
  );
}

export function ScoreHeader({
  match,
  wsStatus,
  reconnectingAttempt,
  user,
  simBusy,
  onSimulate,
}: ScoreHeaderProps) {
  const battingTeam = match ? (match.currentInnings === 1 ? match.teamA : match.teamB) : "Simulated Demo";

  return (
    <header className="border-b border-[var(--kb-border)] bg-[var(--kb-bg)]">
      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h1 className="text-sm font-semibold text-[var(--kb-text)] sm:text-base truncate">
              {match ? match.title : "Demo Match Centre"}
            </h1>
            <StatusBadge status={wsStatus} attempt={reconnectingAttempt} />
            <span className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--kb-muted)]">
              Simulated demo
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PushToggle matchId={match?.id ?? "demo"} />
            {user?.role === "ADMIN" && (
              <div className="hidden sm:flex items-center gap-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] p-0.5">
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("step")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--kb-text)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                  title="Bowl one ball"
                >
                  <StepForward className="h-3.5 w-3.5 text-[var(--kb-accent)]" />
                  Step
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("start")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--kb-accent)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                  title="Start simulator"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("stop")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--kb-danger)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                  title="Stop simulator"
                >
                  <Square className="h-3 w-3" />
                  Stop
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hero live scoreboard strip */}
        <div
          className="mt-2.5 flex flex-wrap items-baseline justify-between gap-4 rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] px-4 py-3"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-baseline gap-4">
            <span className="text-xs font-semibold text-[var(--kb-accent)]">{battingTeam}</span>
            <span className="text-3xl font-bold tracking-tight text-[var(--kb-text)] tabular-nums sm:text-4xl">
              {match ? `${match.totalRuns}/${match.totalWickets}` : "—/—"}
            </span>
            <span className="text-sm font-medium text-[var(--kb-muted)] tabular-nums">
              {match ? `${match.overs} ov` : "0.0 ov"}
            </span>
            {match?.target !== null && match?.target !== undefined && (
              <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-400 tabular-nums">
                Target {match.target}
              </span>
            )}
          </div>

          <div className="flex items-center gap-5 text-xs sm:text-sm">
            <div>
              <span className="text-[var(--kb-muted)]">CRR </span>
              <span className="font-semibold text-[var(--kb-text)] tabular-nums">
                {match ? match.runRate.toFixed(2) : "0.00"}
              </span>
            </div>
            <div>
              <span className="text-[var(--kb-muted)]">Innings </span>
              <span className="font-semibold text-[var(--kb-text)] tabular-nums">
                {match ? match.currentInnings : 1}
              </span>
            </div>
            <div>
              <span className="text-[var(--kb-muted)]">Seq </span>
              <span className="font-semibold text-[var(--kb-accent)] tabular-nums">
                {match ? Math.max(0, match.nextSeq - 1) : 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
