"use client";

import { useState } from "react";
import type { BallDTO } from "@krikbuzz/shared";

function ballBadge(ball: BallDTO): { label: string; className: string } {
  if (ball.isWicket) {
    return {
      label: "W",
      className: "bg-red-800 text-white border-[var(--kb-danger)]",
    };
  }
  if (ball.extraType === "WIDE") {
    return {
      label: "WD",
      className: "bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/40",
    };
  }
  if (ball.extraType === "NO_BALL") {
    return {
      label: "NB",
      className: "bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/40",
    };
  }
  if (ball.extraType === "BYE" || ball.extraType === "LEG_BYE")
    return { label: ball.extraType === "BYE" ? "B" : "LB", className: "border-[var(--kb-border)]" };
  if (ball.runs === 6) {
    return {
      label: "6",
      className: "bg-[var(--kb-accent)] text-[var(--kb-accent-fg)] border-[var(--kb-accent)]",
    };
  }
  if (ball.runs === 4) {
    return {
      label: "4",
      className: "bg-sky-600/15 text-sky-900 dark:text-sky-300 border-sky-500/40",
    };
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return {
      label: "0",
      className: "bg-[var(--kb-elevated)] text-[var(--kb-muted)] border-[var(--kb-border)]",
    };
  }
  return {
    label: String(ball.runs + ball.extras),
    className: "bg-[var(--kb-elevated)] text-[var(--kb-text)] border-[var(--kb-border)]",
  };
}

function describeBall(ball: BallDTO): string {
  const score = `${ball.totalRuns}/${ball.totalWickets} (${ball.overs} ov)`;
  const v = ball.seq % 3;
  if (ball.isWicket) {
    const how = ball.wicketType ?? "out";
    return v === 0
      ? `${ball.bowler} dismisses ${ball.batter} (${how}). Score: ${score}.`
      : v === 1
        ? `Wicket — ${ball.batter} is ${how} off ${ball.bowler}. Now ${score}.`
        : `${ball.batter} departs (${how}, bowled ${ball.bowler}) at ${score}.`;
  }
  if (ball.extraType === "WIDE") {
    return v === 0
      ? `Wide from ${ball.bowler} to ${ball.batter}; ${ball.extras} extra added. Score: ${score}.`
      : `${ball.bowler} strays wide to ${ball.batter}, conceding ${ball.extras} extra. Now ${score}.`;
  }
  if (ball.extraType === "NO_BALL") {
    const runPart = ball.runs > 0 ? ` with ${ball.runs} off the bat` : "";
    return `No-ball from ${ball.bowler} to ${ball.batter}${runPart}; free hit to follow. Score: ${score}.`;
  }
  if (ball.extraType === "BYE" || ball.extraType === "LEG_BYE") {
    const label = ball.extraType === "BYE" ? "bye" : "leg bye";
    return `${ball.extras} ${label}${ball.extras === 1 ? "" : "s"} off ${ball.bowler} to ${ball.batter}. Score: ${score}.`;
  }
  if (ball.runs === 6) {
    return v === 0
      ? `Six — ${ball.batter} takes ${ball.bowler} over the boundary. Score: ${score}.`
      : `${ball.batter} sends ${ball.bowler} for six runs. Now ${score}.`;
  }
  if (ball.runs === 4) {
    return v === 0
      ? `Four — ${ball.batter} scores a boundary off ${ball.bowler}. Score: ${score}.`
      : `${ball.batter} gets four runs off ${ball.bowler}. Now ${score}.`;
  }
  if (ball.runs === 0) {
    return v === 0
      ? `Dot ball — ${ball.bowler} holds ${ball.batter} scoreless. ${score}.`
      : v === 1
        ? `No run from ${ball.batter} off ${ball.bowler}. Still ${score}.`
        : `${ball.bowler} concedes no runs to ${ball.batter}. ${score}.`;
  }
  const unit = ball.runs === 1 ? "single" : `${ball.runs} runs`;
  return v === 0
    ? `${ball.batter} takes a ${unit === "single" ? "single" : `${ball.runs}`} off ${ball.bowler}. Score: ${score}.`
    : v === 1
      ? `${ball.bowler} to ${ball.batter}, ${unit} taken. Now ${score}.`
      : `${ball.batter} adds ${ball.runs} run${ball.runs === 1 ? "" : "s"} off ${ball.bowler}. ${score}.`;
}

export function BallTimeline({ balls, ai }: { balls: BallDTO[]; ai?: boolean }) {
  const [filter, setFilter] = useState("All");
  const recent = balls
    .filter((b) => filter === "All" || (filter === "Wickets" ? b.isWicket : b.runs === 4 || b.runs === 6))
    .reverse();

  return (
    <section
      className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] overflow-hidden"
      aria-label="Ball-by-ball commentary"
    >
      <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-4 py-3">
        <h2 className="text-sm font-medium text-[var(--kb-text)]">Commentary</h2>
        <span className="text-xs text-[var(--kb-muted)] tabular-nums">{balls.length} deliveries</span>
      </div>

      <div className="flex flex-wrap gap-1 p-2">
        {["All", "Boundaries", "Wickets"].map((f) => (
          <button key={f} aria-pressed={f === filter} className="filter" onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      {ai === false && (
        <p className="px-4 pb-3 text-xs text-[var(--kb-muted)]">
          Showing delivery data. AI commentary is off.
        </p>
      )}
      {recent.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--kb-border)] bg-[var(--kb-bg)] px-4 py-2.5">
          {recent
            .slice(0, 14)
            .reverse()
            .map((ball) => {
              const badge = ballBadge(ball);
              return (
                <div
                  key={ball.seq}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-medium tabular-nums ${badge.className}`}
                  title={`Seq #${ball.seq} · ${ball.over - 1}.${ball.ballInOver}`}
                >
                  {badge.label}
                </div>
              );
            })}
        </div>
      )}

      {recent.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-[var(--kb-text)]">No matching deliveries yet</p>
          <p className="mt-1 text-xs text-[var(--kb-muted)]">New deliveries appear here automatically.</p>
        </div>
      ) : (
        <ul
          tabIndex={0}
          aria-label="Deliveries"
          className="max-h-[460px] divide-y divide-[var(--kb-border)] overflow-y-auto"
        >
          {recent.map((ball) => {
            const badge = ballBadge(ball);
            return (
              <li
                key={ball.seq}
                className="px-4 py-3 hover:bg-[var(--kb-elevated)]/60 transition-colors duration-150"
              >
                <div className="flex items-start gap-3">
                  <div className="flex w-9 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-md border text-xs font-medium tabular-nums ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] text-[var(--kb-muted)] tabular-nums">
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--kb-text)]">
                        {ball.freeHit && "Free hit · "}
                        {ball.bowler} to {ball.batter}
                        {ball.isWicket && (
                          <span className="ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium bg-[var(--kb-danger)]/15 text-[var(--kb-danger)]">
                            Wicket · {ball.wicketType ?? "out"}
                          </span>
                        )}
                      </p>
                      <span className="text-xs text-[var(--kb-muted)] tabular-nums">
                        {ball.totalRuns}/{ball.totalWickets} · #{ball.seq}
                      </span>
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-[var(--kb-muted)]">
                      {ball.commentary ?? describeBall(ball)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--kb-muted)]/75">
                      {ball.commentary ? "AI commentary" : ai === false ? "Ball summary" : "Factual summary"}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
