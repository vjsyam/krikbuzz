"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { TopNav } from "@/components/TopNav";

export default function IplTeamPage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? "").toLowerCase();
  const [payload, setPayload] = useState<{
    season?: string;
    available?: boolean;
    message?: string;
    data?: unknown;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    let active = true;
    apiFetch<{ season: string; available: boolean; message?: string; data: unknown }>(
      `/api/ipl/teams/${encodeURIComponent(code)}`
    )
      .then((res) => {
        if (active) setPayload(res);
      })
      .catch(() => {
        if (active) setPayload({ available: false, message: "Could not load franchise squad." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <h1 className="text-xl font-semibold uppercase text-[var(--kb-text)]">{code} Squad</h1>
            <p className="text-xs text-[var(--kb-muted)]">
              Season {payload?.season ?? "2026"} · Supplementary IPL provider
            </p>
          </div>
          <Link href="/ipl" className="text-xs font-medium text-[var(--kb-muted)] hover:text-[var(--kb-text)]">
            Back to IPL hub
          </Link>
        </div>

        <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
          {loading ? (
            <p className="py-10 text-center text-xs text-[var(--kb-muted)]">Loading squad...</p>
          ) : payload?.available && payload.data ? (
            <pre className="max-h-[540px] overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
              {JSON.stringify(payload.data, null, 2)}
            </pre>
          ) : (
            <p className="py-10 text-center text-xs text-[var(--kb-muted)]">
              {payload?.message ?? "Squad data is not currently available."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
