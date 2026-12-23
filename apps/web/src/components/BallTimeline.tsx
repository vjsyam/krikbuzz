"use client";

import type { BallDTO } from "@krikbuzz/shared";
import { Radio, Sparkles } from "lucide-react";

function ballBadge(ball: BallDTO): { label: string; className: string } {
  if (ball.isWicket) {
    return { label: "W", className: "bg-rose-500 text-white border-rose-400" };
  }
  if (ball.extraType === "WIDE") {
    return { label: "WD", className: "bg-amber-500/20 text-amber-300 border-amber-500/40" };
  }
  if (ball.extraType === "NO_BALL") {
    return { label: "NB", className: "bg-amber-500/20 text-amber-300 border-amber-500/40" };
  }
  if (ball.runs === 6) {
    return { label: "6", className: "bg-emerald-500 text-stadium-bg border-emerald-400" };
  }
  if (ball.runs === 4) {
    return { label: "4", className: "bg-sky-500/25 text-sky-300 border-sky-400/50" };
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return { label: "•", className: "bg-slate-800 text-slate-400 border-slate-700" };
  }
  return {
    label: String(ball.runs + ball.extras),
    className: "bg-stadium-elevated text-slate-100 border-stadium-border",
  };
}

export function BallTimeline({ balls }: { balls: BallDTO[] }) {
  const recent = [...balls].reverse();

  return (
    <section
      className="rounded-xl border border-stadium-border bg-stadium-surface overflow-hidden"
      aria-label="Ball-by-ball commentary"
    >
      <div className="flex items-center justify-between border-b border-stadium-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Ball-by-Ball Live Feed</h2>
        </div>
        <span className="text-xs text-stadium-muted tabular-nums">{balls.length} deliveries</span>
      </div>

      {/* Quick strip of latest 12 deliveries */}
      {recent.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-stadium-border/70 bg-stadium-bg/50 px-4 py-2.5">
          {recent
            .slice(0, 12)
            .reverse()
            .map((ball) => {
              const badge = ballBadge(ball);
              return (
                <div
                  key={ball.seq}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${badge.className}`}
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
          <p className="text-sm font-medium text-slate-300">No deliveries recorded yet</p>
          <p className="mt-1 text-xs text-stadium-muted">
            Once an admin starts the match simulator, balls stream here in strict sequence order.
          </p>
        </div>
      ) : (
        <ul className="max-h-[460px] divide-y divide-stadium-border/60 overflow-y-auto">
          {recent.map((ball) => {
            const badge = ballBadge(ball);
            return (
              <li key={ball.seq} className="px-4 py-3 hover:bg-stadium-elevated/40 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="flex flex-col items-center gap-1 pt-0.5">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] font-medium text-stadium-muted tabular-nums">
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-100">
                        {ball.bowler} to {ball.batter}
                        {ball.isWicket && (
                          <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-rose-300">
                            OUT ({ball.wicketType ?? "wicket"})
                          </span>
                        )}
                      </p>
                      <span className="text-xs text-stadium-muted tabular-nums">
                        #{ball.seq} · {ball.totalRuns}/{ball.totalWickets}
                      </span>
                    </div>

                    {ball.commentary ? (
                      <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-slate-300">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{ball.commentary}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-stadium-muted">
                        {ball.runs + ball.extras} run{ball.runs + ball.extras === 1 ? "" : "s"}
                        {ball.extraType !== "NONE" ? ` (${ball.extraType.toLowerCase().replace("_", " ")})` : ""}
                      </p>
                    )}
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
