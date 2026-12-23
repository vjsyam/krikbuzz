"use client";

import { Wifi, WifiOff, RefreshCw, AlertTriangle, LogOut, User, Play, Square, StepForward } from "lucide-react";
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
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300"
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
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300"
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
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300"
        aria-live="polite"
      >
        <WifiOff className="h-3 w-3" />
        Offline
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300"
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
  onOpenAuth,
  onLogout,
  onSimulate,
}: ScoreHeaderProps) {
  const battingTeam = match ? (match.currentInnings === 1 ? match.teamA : match.teamB) : "Match";

  return (
    <header className="sticky top-0 z-30 border-b border-stadium-border bg-stadium-bg/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-stadium-bg font-black tracking-tight shadow-sm">
              K
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                  Krikbuzz Live
                </h1>
                <StatusBadge status={wsStatus} attempt={reconnectingAttempt} />
              </div>
              <p className="text-xs text-stadium-muted">
                {match ? `${match.title} · ${match.venue}` : "Loading match details..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PushToggle matchId={match?.id ?? "demo"} />
            {user?.role === "ADMIN" && (
              <div className="hidden sm:flex items-center gap-1 rounded-lg border border-stadium-border bg-stadium-surface p-1">
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("step")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-200 hover:bg-stadium-elevated disabled:opacity-50"
                  title="Bowl one ball"
                >
                  <StepForward className="h-3.5 w-3.5 text-emerald-400" />
                  Step
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("start")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/15 disabled:opacity-50"
                  title="Start simulator"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("stop")}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-50"
                  title="Stop simulator"
                >
                  <Square className="h-3 w-3" />
                  Stop
                </button>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2 rounded-lg border border-stadium-border bg-stadium-surface px-2.5 py-1.5">
                <User className="h-3.5 w-3.5 text-emerald-400" />
                <span className="max-w-[110px] truncate text-xs font-medium text-slate-200">
                  {user.name}
                </span>
                {user.role === "ADMIN" && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    Admin
                  </span>
                )}
                <button
                  type="button"
                  onClick={onLogout}
                  className="ml-1 text-stadium-muted hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 rounded"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-stadium-bg hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                <Wifi className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Hero live scoreboard strip */}
        <div
          className="mt-3 flex flex-wrap items-baseline justify-between gap-4 rounded-xl border border-stadium-border bg-stadium-surface px-4 py-3"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-baseline gap-4">
            <span className="text-xs font-semibold text-emerald-400">{battingTeam}</span>
            <span className="text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl">
              {match ? `${match.totalRuns}/${match.totalWickets}` : "—/—"}
            </span>
            <span className="text-sm font-medium text-stadium-muted tabular-nums">
              {match ? `${match.overs} ov` : "0.0 ov"}
            </span>
            {match?.target !== null && match?.target !== undefined && (
              <span className="rounded-md bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-300 tabular-nums">
                Target {match.target}
              </span>
            )}
          </div>

          <div className="flex items-center gap-5 text-xs sm:text-sm">
            <div>
              <span className="text-stadium-muted">Run Rate </span>
              <span className="font-semibold text-white tabular-nums">
                {match ? match.runRate.toFixed(2) : "0.00"}
              </span>
            </div>
            <div>
              <span className="text-stadium-muted">Innings </span>
              <span className="font-semibold text-white tabular-nums">
                {match ? match.currentInnings : 1}
              </span>
            </div>
            <div>
              <span className="text-stadium-muted">Seq </span>
              <span className="font-semibold text-emerald-300 tabular-nums">
                {match ? Math.max(0, match.nextSeq - 1) : 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
