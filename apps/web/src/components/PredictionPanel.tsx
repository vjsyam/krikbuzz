"use client";

import { useState } from "react";
import { Target, Trophy, CheckCircle2, AlertCircle } from "lucide-react";
import {
  PREDICTION_BUCKETS,
  type LeaderboardEntryDTO,
  type MatchDTO,
  type PredictionBucket,
} from "@krikbuzz/shared";
import { apiFetch, ApiError } from "@/lib/api";

interface PredictionPanelProps {
  match: MatchDTO | null;
  token: string | null;
  leaderboard: LeaderboardEntryDTO[];
  onRequireAuth: () => void;
}

export function PredictionPanel({
  match,
  token,
  leaderboard,
  onRequireAuth,
}: PredictionPanelProps) {
  const nextPredictableOver = match
    ? match.currentLegalBall > 0
      ? match.currentOver + 1
      : match.currentOver
    : 1;
  const innings = match?.currentInnings ?? 1;

  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>("6-10");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async () => {
    if (!match) return;
    if (!token) {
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
            bucket: selectedBucket,
          }),
        },
        token
      );
      setFeedback({
        type: "ok",
        text: `Locked "${selectedBucket}" runs for Innings ${innings}, Over ${nextPredictableOver}.`,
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
      <section className="rounded-xl border border-stadium-border bg-stadium-surface p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Over Prediction</h2>
          </div>
          <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300 tabular-nums">
            Innings {innings} · Over {nextPredictableOver}
          </span>
        </div>

        <p className="mt-2 text-xs text-stadium-muted">
          Exact bucket: <strong className="text-emerald-300">10 pts</strong> · Adjacent:{" "}
          <strong className="text-sky-300">3 pts</strong>. Locks automatically when the over starts.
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
                className={`rounded-lg border px-2 py-2.5 text-sm font-semibold tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  active
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : "border-stadium-border bg-stadium-bg/60 text-slate-300 hover:border-slate-600"
                }`}
              >
                {bucket}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={submitting || !match || nextPredictableOver > (match?.oversLimit ?? 20)}
          onClick={handleSubmit}
          className="mt-3 w-full rounded-lg bg-emerald-500 py-2 text-xs font-semibold text-stadium-bg hover:bg-emerald-400 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          {submitting
            ? "Submitting..."
            : token
              ? `Submit prediction for Over ${nextPredictableOver}`
              : "Sign in to predict"}
        </button>

        {feedback && (
          <div
            className={`mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-xs ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/30 bg-rose-500/10 text-rose-200"
            }`}
            role="status"
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-stadium-border bg-stadium-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-stadium-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Live Leaderboard</h2>
          </div>
          <span className="text-xs text-stadium-muted tabular-nums">{leaderboard.length} fans</span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-stadium-muted">
            No scored predictions yet. Entries appear as overs complete.
          </p>
        ) : (
          <ul className="divide-y divide-stadium-border/60">
            {leaderboard.slice(0, 10).map((entry) => (
              <li
                key={entry.userId}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-xs font-bold text-stadium-muted tabular-nums">
                    #{entry.rank}
                  </span>
                  <span className="truncate font-medium text-slate-100">{entry.userName}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] text-stadium-muted tabular-nums">
                    {entry.correctCount} exact
                  </span>
                  <span className="font-bold text-emerald-300 tabular-nums">{entry.points} pts</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
