"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Play, Square, StepForward } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { TopNav } from "@/components/TopNav";
import { useMatchStore } from "@/store/useMatchStore";

interface ReadinessResponse {
  status: string;
  instanceId?: string;
  checks?: { database: string; redis: string };
}

export default function AdminPage() {
  const { user, token, match } = useMatchStore();
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<ReadinessResponse>("/api/ready")
      .then(setReadiness)
      .catch(() => setReadiness({ status: "unreachable" }));
  }, []);

  const trigger = async (action: "start" | "stop" | "step") => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{ status: string }>(
        "/api/matches/demo/simulate",
        { method: "POST", body: JSON.stringify({ action, intervalMs: 2000 }) },
        token
      );
      setStatusMessage(`Simulator action succeeded: ${res.status}`);
    } catch (err) {
      setStatusMessage(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-5">
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold text-[var(--kb-text)]">Administration</h1>
          <Link href="/matches/demo" className="text-xs font-medium text-[var(--kb-accent)] hover:underline">
            Match centre
          </Link>
        </div>

        {user?.role !== "ADMIN" ? (
          <div className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-6 text-sm text-[var(--kb-muted)]">
            Admin role required. All simulation actions are enforced server-side.
          </div>
        ) : (
          <>
            <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--kb-text)]">Demo Match Simulator</h2>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">Match ID</p>
                  <p className="mt-1 font-semibold text-[var(--kb-text)]">demo</p>
                </div>
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">Current Sequence</p>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--kb-text)]">
                    {match ? Math.max(0, match.nextSeq - 1) : "—"}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">Innings / Overs</p>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--kb-text)]">
                    {match ? `I${match.currentInnings} · ${match.overs}` : "—"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void trigger("step")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-elevated)] px-4 text-xs font-medium text-[var(--kb-text)] disabled:opacity-50"
                >
                  <StepForward className="h-3.5 w-3.5" />
                  Generate delivery
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void trigger("start")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[var(--kb-accent)] px-4 text-xs font-semibold text-[var(--kb-accent-fg)] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start simulator
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void trigger("stop")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[var(--kb-danger)]/40 bg-[var(--kb-danger)]/10 px-4 text-xs font-medium text-[var(--kb-danger)] disabled:opacity-50"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop simulator
                </button>
              </div>

              {statusMessage && (
                <p className="text-xs text-[var(--kb-muted)]" role="status">
                  {statusMessage}
                </p>
              )}
            </section>

            <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--kb-text)]">Service Readiness</h2>
              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">Overall</p>
                  <p className="mt-1 font-semibold text-[var(--kb-text)]">
                    {readiness?.status ?? "checking..."}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">PostgreSQL</p>
                  <p className="mt-1 font-semibold text-[var(--kb-text)]">
                    {readiness?.checks?.database ?? "unknown"}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--kb-border)] p-3">
                  <p className="text-[var(--kb-muted)]">Redis</p>
                  <p className="mt-1 font-semibold text-[var(--kb-text)]">
                    {readiness?.checks?.redis ?? "unknown"}
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
