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
                      {ai && !ball.commentary && <span>Delivery data · </span>}
                      {ball.commentary ??
                        `${ball.runs + ball.extras} run${ball.runs + ball.extras === 1 ? "" : "s"}${
                          ball.extraType !== "NONE"
                            ? ` (${ball.extraType.toLowerCase().replace("_", " ")})`
                            : ""
                        }`}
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
