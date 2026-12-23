"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { TopNav } from "@/components/TopNav";

type IplTab = "overview" | "schedule" | "points" | "squads";

interface DiscoveredSeason {
  seriesId: string;
  name: string;
  season: string | null;
}

interface ProviderPayload {
  available?: boolean;
  stale?: boolean;
  message?: string;
  data?: unknown;
}

interface IplOverviewResponse {
  configured: boolean;
  available: boolean;
  seasons: DiscoveredSeason[];
  selectedSeriesId: string | null;
  message?: string;
  schedule: ProviderPayload | null;
  standings: ProviderPayload | null;
  squads: ProviderPayload | null;
}

export default function IplHubPage() {
  const [tab, setTab] = useState<IplTab>("overview");
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>("");
  const [overview, setOverview] = useState<IplOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = selectedSeriesId ? `?seriesId=${encodeURIComponent(selectedSeriesId)}` : "";
    apiFetch<IplOverviewResponse>(`/api/ipl/overview${qs}`)
      .then((res) => {
        if (!active) return;
        setOverview(res);
        if (!selectedSeriesId && res.selectedSeriesId) {
          setSelectedSeriesId(res.selectedSeriesId);
        }
      })
      .catch(() => {
        if (!active) return;
        setOverview({
          configured: false,
          available: false,
          seasons: [],
          selectedSeriesId: null,
          message: "Could not reach Krikbuzz API for IPL discovery.",
          schedule: null,
          standings: null,
          squads: null,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSeriesId]);

  const tabBtn = (active: boolean) =>
    `relative px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
      active
        ? "text-[var(--kb-text)] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[var(--kb-accent)]"
        : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
    }`;

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <header className="border-b border-[var(--kb-border)] bg-[var(--kb-surface)]">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-[var(--kb-text)]">IPL Hub</h1>
              <p className="mt-0.5 text-xs text-[var(--kb-muted)]">
                Dynamically discovered from Cricbuzz league series (no hardcoded seasons)
              </p>
            </div>

            {overview && overview.seasons.length > 0 && (
              <select
                aria-label="Select IPL season"
                value={selectedSeriesId}
                onChange={(e) => setSelectedSeriesId(e.target.value)}
                className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-1.5 text-xs text-[var(--kb-text)]"
              >
                {overview.seasons.map((s) => (
                  <option key={s.seriesId} value={s.seriesId}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="mt-4 flex gap-1 overflow-x-auto" role="tablist">
            {(["overview", "schedule", "points", "squads"] as IplTab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={tabBtn(tab === t)}
              >
                {t === "points" ? "Points table" : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
        {loading ? (
          <div className="h-48 animate-pulse rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)]" />
        ) : !overview?.configured || !overview.selectedSeriesId ? (
          <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-6">
            <p className="text-sm font-medium text-[var(--kb-text)]">
              IPL data source not yet configured
            </p>
            <p className="mt-1 text-xs text-[var(--kb-muted)]">
              {overview?.message ??
                "Add CRICBUZZ_API_KEY in server environment variables to discover IPL seasons, points tables, and squads dynamically."}
            </p>
            <Link
              href="/matches/demo"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-[var(--kb-accent)] px-4 text-xs font-medium text-[var(--kb-accent-fg)]"
            >
              Open always-live demo
            </Link>
          </section>
        ) : (
          <>
            {(tab === "overview" || tab === "points") && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <h2 className="text-sm font-medium text-[var(--kb-text)]">Points table</h2>
                {overview.standings?.available && overview.standings.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(overview.standings.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-2 text-xs text-[var(--kb-muted)]">
                    {overview.standings?.message ?? "Points table not available for this season."}
                  </p>
                )}
              </section>
            )}

            {(tab === "overview" || tab === "schedule") && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <h2 className="text-sm font-medium text-[var(--kb-text)]">Schedule & results</h2>
                {overview.schedule?.available && overview.schedule.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(overview.schedule.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-2 text-xs text-[var(--kb-muted)]">
                    {overview.schedule?.message ?? "Schedule not available for this season."}
                  </p>
                )}
              </section>
            )}

            {tab === "squads" && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <h2 className="text-sm font-medium text-[var(--kb-text)]">Squads</h2>
                {overview.squads?.available && overview.squads.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(overview.squads.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-2 text-xs text-[var(--kb-muted)]">
                    {overview.squads?.message ?? "Squads not available for this season."}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
