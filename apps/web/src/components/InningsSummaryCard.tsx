"use client";

import type { InningsSummaryDTO } from "@krikbuzz/shared";
import { Sparkles, CheckCircle2 } from "lucide-react";

export function InningsSummaryCard({ summaries }: { summaries: InningsSummaryDTO[] }) {
  return (
    <section
      className="rounded-xl border border-stadium-border bg-stadium-surface p-4"
      aria-label="AI Innings Summary"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">AI Innings Summary</h2>
        </div>
        <span className="text-[11px] text-stadium-muted">3 grounded highlights</span>
      </div>

      {summaries.length === 0 ? (
        <p className="mt-3 text-xs text-stadium-muted">
          Summaries are generated automatically when an innings concludes (requires configured AI
          provider).
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {summaries.map((summary) => (
            <div
              key={summary.innings}
              className="rounded-lg border border-stadium-border/70 bg-stadium-bg/50 p-3"
            >
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-300">Innings {summary.innings}</span>
                <span className="text-stadium-muted">{summary.model}</span>
              </div>
              <ul className="space-y-1.5">
                {summary.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
