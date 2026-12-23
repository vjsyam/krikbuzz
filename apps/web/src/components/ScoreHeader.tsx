"use client";

import { WifiOff, RefreshCw, AlertTriangle, Play, Square, StepForward } from "lucide-react";
import type { MatchDTO, PublicUserDTO } from "@krikbuzz/shared";
import type { WsConnectionStatus } from "@/store/useMatchStore";
import { simulationResult } from "@/lib/matches";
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

function StatusIndicator({ status, attempt }: { status: WsConnectionStatus; attempt: number }) {
  if (status === "live") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] dark:text-red-400"
        aria-live="polite"
      >
        <span className="h-2 w-2 rounded-full bg-[#DC2626] animate-live-dot" />
        LIVE
      </span>
    );
  }
  if (status === "reconnecting" || status === "connecting") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400"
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
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--kb-muted)]"
        aria-live="polite"
      >
        <WifiOff className="h-3 w-3" />
        Offline
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--kb-danger)]"
      aria-live="polite"
    >
      <AlertTriangle className="h-3 w-3" />
      Connection error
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
  const battingTeam = match ? (match.currentInnings === 1 ? match.teamA : match.teamB) : "—";
  const bowlingTeam = match ? (match.currentInnings === 1 ? match.teamB : match.teamA) : "—";

  return (
    <header className="border-b border-[var(--kb-border)] bg-[var(--kb-surface)]">
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        {/* Top context line */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--kb-border)]">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--kb-muted)]">
            {match?.status === "COMPLETED" ? (
              <strong>FINAL</strong>
            ) : wsStatus === "live" && !match?.simulationRunning ? (
              <strong>{match?.nextSeq === 1 ? "Scheduled" : "Paused"}</strong>
            ) : (
              <StatusIndicator status={wsStatus} attempt={reconnectingAttempt} />
            )}
            <span className="text-[var(--kb-border)]">|</span>
            <h1 className="font-semibold text-[var(--kb-text)]">
              {match ? match.title : "Loading match..."}
            </h1>
            <span className="hidden sm:inline text-[var(--kb-border)]">·</span>
            <span className="hidden sm:inline">{match?.venue ?? ""}</span>
            <span className="rounded bg-[var(--kb-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--kb-muted)]">
              SIMULATED · T{match?.oversLimit}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wsStatus !== "offline" && match && match.status !== "COMPLETED" && (
              <PushToggle matchId={match.id} />
            )}
            {match && match.status !== "COMPLETED" && user?.role === "ADMIN" && (
              <div className="flex items-center gap-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] p-0.5">
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("step")}
                  className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-[var(--kb-text)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                >
                  <StepForward className="h-3.5 w-3.5 text-[var(--kb-accent)]" />
                  Step
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => onSimulate("start")}
                  className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-[var(--kb-accent)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </button>
                <button
                  type="button"
                  disabled={simBusy || match.id === "demo"}
                  title={match.id === "demo" ? "The demo runs continuously" : undefined}
                  onClick={() => onSimulate("stop")}
                  className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-[var(--kb-danger)] hover:bg-[var(--kb-elevated)] disabled:opacity-50"
                >
                  <Square className="h-3 w-3" />
                  Stop
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Dominant editorial score strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-6" aria-live="polite">
          <div className="flex flex-wrap items-baseline gap-4">
            <div>
              <p className="text-xs font-medium text-[var(--kb-muted)]">
                {battingTeam} <span className="font-normal">vs {bowlingTeam}</span>
              </p>
              <div className="mt-0.5 flex items-baseline gap-3">
                <span className="text-4xl font-semibold tracking-tight text-[var(--kb-text)] tabular-nums sm:text-5xl">
                  {match ? `${match.totalRuns}/${match.totalWickets}` : "—/—"}
                </span>
                <span className="text-lg font-normal text-[var(--kb-muted)] tabular-nums">
                  ({match ? match.overs : "0.0"})
                </span>
              </div>
            </div>

            {match?.target !== null && match?.target !== undefined && (
              <div className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-1.5">
                <p className="text-[11px] text-[var(--kb-muted)]">Target</p>
                <p className="text-base font-semibold tabular-nums text-[var(--kb-text)]">{match.target}</p>
              </div>
            )}
          </div>

          {/* Right-aligned structured match metrics */}
          <dl className="flex items-center divide-x divide-[var(--kb-border)] text-sm">
            <div className="pr-5">
              <dt className="text-[11px] text-[var(--kb-muted)]">Run rate</dt>
              <dd className="text-lg font-semibold tabular-nums text-[var(--kb-text)]">
                {match ? match.runRate.toFixed(2) : "0.00"}
              </dd>
            </div>
            <div className="px-5">
              <dt className="text-[11px] text-[var(--kb-muted)]">Innings</dt>
              <dd className="text-lg font-semibold tabular-nums text-[var(--kb-text)]">
                {match ? match.currentInnings : 1}
              </dd>
            </div>
            <div className="pl-5">
              <dt className="text-[11px] text-[var(--kb-muted)]">Sequence</dt>
              <dd className="text-lg font-semibold tabular-nums text-[var(--kb-accent)]">
                #{match ? Math.max(0, match.nextSeq - 1) : 0}
              </dd>
            </div>
          </dl>
        </div>
        {match && (
          <p className="mt-3 text-sm font-medium" role="status">
            {simulationResult(match)}
          </p>
        )}
      </div>
    </header>
  );
}
