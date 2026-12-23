"use client";

import { useSimulations } from "@/lib/matches";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import Link from "next/link";
import type { LeaderboardEntryDTO } from "@krikbuzz/shared";
import { apiFetch } from "@/lib/api";
import { TopNav } from "@/components/TopNav";
import { useMatchStore } from "@/store/useMatchStore";

export default function LeaderboardPage() {
  const { user } = useMatchStore();
  const [id, setId] = useState("demo");
  const sims = useSimulations();
  const {
    data,
    isLoading: loading,
    error,
  } = useQuery({
    queryKey: ["rankings", id],
    queryFn: () =>
      apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>(
        "/api/matches/" + encodeURIComponent(id) + "/leaderboard",
      ),
    refetchInterval: 10000,
  });
  const entries = data?.leaderboard ?? [];

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-[var(--kb-text)]">Leaderboard</h1>
            <p className="text-xs text-[var(--kb-muted)]">
              Rankings for
              <select
                className="filter max-w-full bg-[var(--kb-bg)]"
                aria-label="Match"
                value={id}
                onChange={(e) => setId(e.target.value)}
              >
                {sims.data?.matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} · {m.status}
                  </option>
                ))}
              </select>
            </p>
          </div>
          <Link
            href={"/matches/" + encodeURIComponent(id)}
            className="text-xs font-medium text-[var(--kb-accent)] hover:underline"
          >
            Back to match
          </Link>
        </div>

        <div className="overflow-hidden rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)]">
          {loading ? (
            <p className="px-4 py-12 text-center text-xs text-[var(--kb-muted)]">Loading rankings...</p>
          ) : error ? (
            <p className="px-4 py-12 text-center text-xs text-[var(--kb-danger)]" role="alert">
              {error.message}
            </p>
          ) : entries.length === 0 ? (
            <p className="px-4 py-12 text-center text-xs text-[var(--kb-muted)]">
              No settled predictions yet. Rankings update automatically as overs finish.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-[var(--kb-elevated)] text-xs text-[var(--kb-muted)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rank</th>
                    <th className="px-4 py-2.5 font-medium">Fan</th>
                    <th className="px-4 py-2.5 text-right font-medium">Points</th>
                    <th className="px-4 py-2.5 text-right font-medium">Exact</th>
                    <th className="px-4 py-2.5 text-right font-medium">Adjacent</th>
                    <th className="px-4 py-2.5 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--kb-border)]">
                  {entries.map((entry) => {
                    const isMe = user?.id === entry.userId;
                    return (
                      <tr key={entry.userId} className={isMe ? "bg-[var(--kb-accent)]/10" : undefined}>
                        <td className="px-4 py-2.5 font-medium tabular-nums text-[var(--kb-muted)]">
                          #{entry.rank}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[var(--kb-text)]">
                          {entry.userName}
                          {isMe && <span className="ml-2 text-xs text-[var(--kb-accent)]">(you)</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--kb-text)]">
                          {entry.points}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--kb-muted)]">
                          {entry.correctCount}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--kb-muted)]">
                          {entry.adjacentCount}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--kb-muted)]">
                          {entry.accuracy.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
