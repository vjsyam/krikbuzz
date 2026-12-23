"use client";

import {useQuery} from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import {
  PREDICTION_BUCKETS,
  type LeaderboardEntryDTO,
  type MatchDTO,
  type PredictionBucket,
} from "@krikbuzz/shared";
import { useMatchStore } from "@/store/useMatchStore";
import { apiFetch, ApiError } from "@/lib/api";

interface PredictionPanelProps {
  match: MatchDTO | null;
  token: string | null;
  leaderboard: LeaderboardEntryDTO[];
  onRequireAuth: () => void;
}

export function PredictionPanel({ match, token, leaderboard, onRequireAuth }: PredictionPanelProps) {
  const latest = useMatchStore((s) => s.balls.at(-1));
  const nextPredictableOver = match
    ? match.currentLegalBall > 0 ||
      (latest?.innings === match.currentInnings && latest.over === match.currentOver)
      ? match.currentOver + 1
      : match.currentOver
    : 1;
  const innings = match?.currentInnings ?? 1;

  const signedIn = useMatchStore((state) => Boolean(state.user));
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>("6-10");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const viewer=useMatchStore(state=>state.user?.id);
  const history=useQuery({
    queryKey:["my-predictions",viewer,match?.id,match?.cycle,innings,nextPredictableOver,match?.status],
    enabled:!!viewer&&!!match,
    queryFn:()=>apiFetch<{predictions:{id:string;innings:number;over:number;bucket:string;status:string;pointsAwarded:number}[]}>("/api/matches/"+match?.id+"/predictions/me",{},token),
    retry:false
  });
  const mine=history.data?.predictions??[];
  const submitted=mine.some(p=>p.innings===innings&&p.over===nextPredictableOver);
  const handleSubmit = async () => {
    if (!match) return;
    if (!signedIn) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(
        `/api/matches/${encodeURIComponent(match.id)}/predictions`,
        {
          method: "POST",
          body: JSON.stringify({
            innings,
            over: nextPredictableOver,
            cycle: match.cycle,
            bucket: selectedBucket,
          }),
        },
        token,
      );
      void history.refetch();
      setFeedback({
        type: "ok",
        text: `Submitted ${selectedBucket} runs for Innings ${innings}, Over ${nextPredictableOver}`,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not submit prediction";
      setFeedback({ type: "err", text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
        {!match || match.status === "COMPLETED" || nextPredictableOver > match.oversLimit ? (
          <p className="text-sm" role="status">
            {match?.status === "COMPLETED"
              ? "Match finished. Predictions are closed."
              : "Predictions are closed for this innings."}
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-[var(--kb-text)]">Over prediction</h2>
              <span className="text-xs text-[var(--kb-muted)] tabular-nums">
                I{innings} · Over {nextPredictableOver}
              </span>
            </div>

            <p className="mt-1.5 text-xs text-[var(--kb-muted)]">
              Exact bucket: 10 pts · Adjacent: 3 pts. Locks on first delivery.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Run bucket">
              {PREDICTION_BUCKETS.map((bucket) => {
                const active = selectedBucket === bucket;
                return (
                  <button
                    key={bucket}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBucket(bucket)}
                    className={`rounded-md border px-2 py-2.5 text-sm font-medium tabular-nums transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--kb-accent)] ${
                      active
                        ? "border-[var(--kb-accent)] bg-[var(--kb-accent)]/15 text-[var(--kb-text)]"
                        : "border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                    }`}
                  >
                    {bucket}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={submitted || submitting || !match || nextPredictableOver > (match?.oversLimit ?? 20)}
              onClick={handleSubmit}
              className="mt-3 h-10 w-full rounded-md bg-[var(--kb-accent)] text-xs font-medium text-[var(--kb-accent-fg)] hover:opacity-90 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--kb-accent)]"
            >
              {submitting
                ? "Submitting..."
                : signedIn
                  ? `Predict Over ${nextPredictableOver}`
                  : "Sign in to predict"}
            </button>

            {feedback && (
              <div
                className={`mt-2.5 flex items-start gap-1.5 rounded-md border px-2.5 py-2 text-xs ${
                  feedback.type === "ok"
                    ? "border-[var(--kb-accent)]/30 bg-[var(--kb-accent)]/10 text-[var(--kb-text)]"
                    : "border-[var(--kb-danger)]/30 bg-[var(--kb-danger)]/10 text-[var(--kb-danger)]"
                }`}
                role="status"
              >
                {feedback.type === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--kb-accent)]" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </>
        )}
      </section>

      <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-4 py-3">
          <div>{mine.slice(0,3).map(p=><p className="mb-2 text-xs" key={p.id}>I{p.innings} · Over {p.over} · {p.bucket} · {p.status}{p.status==="SETTLED"?" +"+p.pointsAwarded+" pts":""}</p>)}<h2 className="text-sm font-medium text-[var(--kb-text)]">Leaderboard</h2></div>
          <span className="text-xs text-[var(--kb-muted)] tabular-nums">
            {leaderboard.length} {leaderboard.length === 1 ? "fan" : "fans"}
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[var(--kb-muted)]">
            Rankings update as completed overs settle.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--kb-border)]">
            {leaderboard.slice(0, 10).map((entry) => (
              <li key={entry.userId} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-[var(--kb-muted)] tabular-nums">#{entry.rank}</span>
                  <span className="truncate font-medium text-[var(--kb-text)]">{entry.userName}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[var(--kb-muted)] tabular-nums">{entry.correctCount} exact</span>
                  <span className="font-semibold text-[var(--kb-accent)] tabular-nums">
                    {entry.points} pts
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
