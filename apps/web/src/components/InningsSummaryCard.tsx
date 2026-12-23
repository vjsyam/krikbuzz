"use client";

import type { InningsSummaryDTO } from "@krikbuzz/shared";

export function InningsSummaryCard({
  summaries,
  enabled,
}: {
  enabled?: boolean;
  summaries: InningsSummaryDTO[];
}) {
  return (
    <section
      className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4"
      aria-label="Innings summary"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-[var(--kb-text)]">Innings summary</h2>
        {summaries.length > 0 && (
          <span className="text-[11px] text-[var(--kb-muted)]">3 highlights per innings</span>
        )}
      </div>

      {summaries.length === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-[var(--kb-muted)]">
          {enabled === false
            ? "AI summaries are not configured."
            : "No summary available yet. Summaries are generated after each innings."}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {summaries.map((summary) => (
            <div
              key={summary.innings}
              className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] p-3"
            >
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--kb-accent)]">Innings {summary.innings}</span>
                <span className="text-[var(--kb-muted)]">{summary.model}</span>
              </div>
              <ul className="space-y-1.5 list-disc pl-4 text-xs text-[var(--kb-text)]">
                {summary.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
