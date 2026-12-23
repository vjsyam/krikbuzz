"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { TopNav } from "@/components/TopNav";

type IplTab = "overview" | "schedule" | "points" | "teams" | "winners";

const FRANCHISES: Array<{ code: string; name: string }> = [
  { code: "csk", name: "Chennai Super Kings" },
  { code: "mi", name: "Mumbai Indians" },
  { code: "rcb", name: "Royal Challengers Bengaluru" },
  { code: "kkr", name: "Kolkata Knight Riders" },
  { code: "srh", name: "Sunrisers Hyderabad" },
  { code: "dc", name: "Delhi Capitals" },
  { code: "pbks", name: "Punjab Kings" },
  { code: "rr", name: "Rajasthan Royals" },
  { code: "gt", name: "Gujarat Titans" },
  { code: "lsg", name: "Lucknow Super Giants" },
];

interface ProviderPayload {
  configured?: boolean;
  available?: boolean;
  stale?: boolean;
  message?: string;
  data?: unknown;
}

export default function IplHubPage() {
  const [tab, setTab] = useState<IplTab>("overview");
  const [season, setSeason] = useState("2026");
  const [schedule, setSchedule] = useState<ProviderPayload | null>(null);
  const [standings, setStandings] = useState<ProviderPayload | null>(null);
  const [winners, setWinners] = useState<ProviderPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ season: string; schedule: ProviderPayload; standings: ProviderPayload }>(
        "/api/ipl/overview"
      ),
      apiFetch<ProviderPayload>("/api/ipl/winners"),
    ])
      .then(([overview, winRes]) => {
        if (!active) return;
        setSeason(overview.season);
        setSchedule(overview.schedule);
        setStandings(overview.standings);
        setWinners(winRes);
      })
      .catch(() => {
        if (!active) return;
        setSchedule({ available: false, message: "Could not reach IPL supplementary API." });
        setStandings({ available: false, message: "Could not reach IPL supplementary API." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-xl font-semibold text-[var(--kb-text)]">IPL {season} Hub</h1>
              <p className="mt-0.5 text-xs text-[var(--kb-muted)]">
                Season-aware standings, schedule, franchise squads, and historical winners (supplementary source)
              </p>
            </div>
            <span className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-2 py-0.5 text-xs text-[var(--kb-muted)]">
              Season {season}
            </span>
          </div>
          <div className="mt-4 flex gap-1 overflow-x-auto" role="tablist">
            {(["overview", "schedule", "points", "teams", "winners"] as IplTab[]).map((t) => (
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

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {tab === "teams" || tab === "overview" ? (
          <section className="mb-6">
            <h2 className="mb-3 text-sm font-medium text-[var(--kb-text)]">Franchises</h2>
            <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-5">
              {FRANCHISES.map((f) => (
                <Link
                  key={f.code}
                  href={`/ipl/teams/${f.code}`}
                  className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-3.5 hover:bg-[var(--kb-elevated)] transition-colors"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--kb-text)]">
                    {f.code}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--kb-muted)] truncate">{f.name}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {loading ? (
          <div className="h-48 animate-pulse rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)]" />
        ) : (
          <div className="space-y-5">
            {(tab === "overview" || tab === "points") && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-[var(--kb-text)]">Points table</h2>
                  {standings?.stale && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400">Cached</span>
                  )}
                </div>
                {standings?.available && standings.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(standings.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-3 text-xs text-[var(--kb-muted)]">
                    {standings?.message ?? "IPL standings are currently unavailable."}
                  </p>
                )}
              </section>
            )}

            {(tab === "overview" || tab === "schedule") && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <h2 className="text-sm font-medium text-[var(--kb-text)]">Schedule</h2>
                {schedule?.available && schedule.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(schedule.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-3 text-xs text-[var(--kb-muted)]">
                    {schedule?.message ?? "IPL schedule is currently unavailable."}
                  </p>
                )}
              </section>
            )}

            {tab === "winners" && (
              <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4">
                <h2 className="text-sm font-medium text-[var(--kb-text)]">Historical winners</h2>
                {winners?.available && winners.data ? (
                  <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-[var(--kb-bg)] p-3 text-xs text-[var(--kb-text)]">
                    {JSON.stringify(winners.data, null, 2)}
                  </pre>
                ) : (
                  <p className="mt-3 text-xs text-[var(--kb-muted)]">
                    {winners?.message ?? "Historical winners data is currently unavailable."}
                  </p>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
