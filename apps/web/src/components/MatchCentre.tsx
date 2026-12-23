"use client";

import { useEffect, useState } from "react";
import type {
  BallDTO,
  ChatMessageDTO,
  InningsSummaryDTO,
  LeaderboardEntryDTO,
  MatchDTO,
} from "@krikbuzz/shared";
import { apiFetch, ApiError } from "@/lib/api";
import { loadOfflineSnapshotAsync, saveOfflineSnapshot } from "@/lib/offlineCache";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { useMatchStore } from "@/store/useMatchStore";
import { TopNav } from "@/components/TopNav";
import { ScoreHeader } from "@/components/ScoreHeader";
import { BallTimeline } from "@/components/BallTimeline";
import { ScorecardTable } from "@/components/ScorecardTable";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { PredictionPanel } from "@/components/PredictionPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { AskMatchPanel } from "@/components/AskMatchPanel";
import { InningsSummaryCard } from "@/components/InningsSummaryCard";
import { AuthDialog } from "@/components/AuthDialog";
import { OfflineBanner } from "@/components/OfflineBanner";

import { LiveFacts, Lineups } from "./LiveFacts";
import Link from "next/link";

type MainTab = "commentary" | "scorecard" | "analytics" | "summary" | "squads" | "info";
type SideTab = "predict" | "chat" | "ask";

export default function MatchCentrePage({ matchId }: { matchId: string }) {
  const {
    token,
    user,
    match,
    balls,
    chatMessages,
    leaderboard,
    summaries,
    wsStatus,
    reconnectingAttempt,
    lastError,
    setSession,
    setMatch,
    setBalls,
    setChatMessages,
    setLeaderboard,
    setSummaries,
  } = useMatchStore();

  const [mainTab, setMainTab] = useState<MainTab>("commentary");
  const [sideTab, setSideTab] = useState<SideTab>("predict");
  const [authOpen, setAuthOpen] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const [revision, setRevision] = useState(0);
  const [ai, setAi] = useState<boolean>();
  useEffect(() => {
    const reload = () => setRevision((n) => n + 1);
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCachedAt(null);
    setAi(undefined);
    useMatchStore.setState({
      match: null,
      balls: [],
      lastSeq: 0,
      summaries: [],
      chatMessages: [],
      leaderboard: [],
      lastError: null,
      wsStatus: "connecting",
      reconnectingAttempt: 0,
    });
    const hydrate = async () => {
      const warnings: string[] = [];
      const optional = async <T,>(request: Promise<T>, fallback: T, name: string) => {
        try {
          return await request;
        } catch {
          warnings.push(name);
          return fallback;
        }
      };
      try {
        const matchRes = await apiFetch<{ match: MatchDTO; simulationRunning: boolean }>(
          `/api/matches/${matchId}`,
        );
        const { cycle, cycleStart, nextSeq } = matchRes.match;
        const [ballsRes, lbRes, chatRes, sumRes] = await Promise.all([
          apiFetch<{ balls: BallDTO[] }>(
            `/api/matches/${matchId}/balls?since=${cycleStart - 1}&cycle=${cycle}`,
          ),
          optional(
            apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>(`/api/matches/${matchId}/leaderboard`),
            { leaderboard: [] },
            "Leaderboard",
          ),
          optional(
            apiFetch<{ messages: ChatMessageDTO[] }>(`/api/matches/${matchId}/chat`),
            { messages: [] },
            "Chat",
          ),
          optional(
            apiFetch<{ summaries: InningsSummaryDTO[]; aiConfigured?: boolean }>(
              `/api/matches/${matchId}/summary?cycle=${cycle}`,
            ),
            { summaries: [] },
            "Summary",
          ),
        ]);
        if (cancelled) return;
        setAi(sumRes.aiConfigured);
        setMatch({ ...matchRes.match, simulationRunning: matchRes.simulationRunning });
        setBalls(ballsRes.balls.filter((b) => b.seq < nextSeq));
        if (nextSeq === cycleStart) useMatchStore.setState({ lastSeq: cycleStart - 1 });
        setLeaderboard(lbRes.leaderboard);
        setChatMessages(chatRes.messages);
        setSummaries(sumRes.summaries);
        setLoadError(
          warnings.length ? warnings.join(", ") + " unavailable. Scores are still available." : null,
        );
        setCachedAt(null);
      } catch (err) {
        if (cancelled) return;
        const cached = await loadOfflineSnapshotAsync(matchId);
        if (cancelled) return;
        if (cached && cached.match.id === matchId) {
          setLoadError(null);
          setMatch(cached.match);
          setBalls(cached.balls);
          setCachedAt(cached.savedAt);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Could not reach Krikbuzz Live API. Check your connection.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [matchId, revision, setBalls, setChatMessages, setLeaderboard, setMatch, setSummaries]);

  useEffect(() => {
    if (
      !cachedAt &&
      match?.id === matchId &&
      balls.at(-1)?.seq === match.nextSeq - 1 &&
      match.cycle === balls[0]?.cycle
    ) {
      try {
        localStorage.setItem("kb:last-match", matchId);
      } catch {}
      void saveOfflineSnapshot(matchId, {
        match,
        balls,
        savedAt: new Date().toISOString(),
      });
    }
  }, [match, matchId, balls, cachedAt]);

  useMatchSocket(matchId, !loading && !cachedAt && match?.id === matchId);

  const offline = !!cachedAt || wsStatus === "offline";
  useEffect(() => {
    if (loading || offline || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.ready
      .then((r) =>
        r.active?.postMessage({
          type: "cache",
          path: location.pathname,
          assets: Array.from(
            document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
              "script[src],link[rel=stylesheet]",
            ),
            (a) => ("src" in a ? a.src : a.href),
          ),
        }),
      )
      .catch(() => undefined);
  }, [loading, offline, matchId]);
  const handleSimulate = async (action: "start" | "stop" | "step") => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setSimBusy(true);
    try {
      await apiFetch(
        `/api/matches/${matchId}/simulate`,
        { method: "POST", body: JSON.stringify({ action, intervalMs: 2800 }) },
        token,
      );
      setLoadError(null);
      if (action !== "step")
        useMatchStore.setState((s) => ({
          match: s.match?.id === matchId ? { ...s.match, simulationRunning: action === "start" } : s.match,
        }));
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Simulator action failed");
    } finally {
      setSimBusy(false);
    }
  };

  const tabBtn = (active: boolean) =>
    `relative px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
      active
        ? "text-[var(--kb-accent)] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[var(--kb-accent)]"
        : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--kb-bg)]">
      {(wsStatus === "offline" || cachedAt) && <OfflineBanner savedAt={cachedAt} />}
      <TopNav />
      {!loading && !match ? (
        <main role="alert" className="directory">
          {loadError || "Match unavailable."}{" "}
          <button className="underline" onClick={() => setRevision((n) => n + 1)}>
            Retry
          </button>{" "}
          · <Link href="/">Browse matches</Link>
        </main>
      ) : (
        <>
          <ScoreHeader
            match={match?.id === matchId ? match : null}
            wsStatus={cachedAt ? "offline" : wsStatus}
            reconnectingAttempt={reconnectingAttempt}
            user={offline ? null : user}
            simBusy={simBusy}
            onOpenAuth={() => setAuthOpen(true)}
            onLogout={() => setSession(null, null)}
            onSimulate={(action) => void handleSimulate(action)}
          />

          {/* Clean horizontal match tab bar */}
          <div className="border-b border-[var(--kb-border)] bg-[var(--kb-surface)]">
            <div
              className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1 overflow-x-auto px-4 sm:px-6"
              role="tablist"
              aria-label="Match sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === "commentary"}
                onClick={() => setMainTab("commentary")}
                className={tabBtn(mainTab === "commentary")}
              >
                Live
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === "scorecard"}
                onClick={() => setMainTab("scorecard")}
                className={tabBtn(mainTab === "scorecard")}
              >
                Scorecard
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === "analytics"}
                onClick={() => setMainTab("analytics")}
                className={tabBtn(mainTab === "analytics")}
              >
                Analytics
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === "summary"}
                onClick={() => setMainTab("summary")}
                className={tabBtn(mainTab === "summary")}
              >
                Innings summary
              </button>
              {(["squads", "info"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={mainTab === t}
                  onClick={() => setMainTab(t)}
                  className={tabBtn(mainTab === t)}
                >
                  {t === "info" ? "Match info" : "Squads"}
                </button>
              ))}
            </div>
            {!offline && (
              <div className="flex justify-around lg:hidden">
                {(["predict", "chat", "ask"] as const).map((t) => (
                  <a className="filter capitalize" key={t} href="#fan" onClick={() => setSideTab(t)}>
                    {t === "ask" ? "Ask Match" : t} ↓
                  </a>
                ))}
              </div>
            )}
          </div>

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
            {(loadError || lastError) && (
              <div
                className="mb-4 rounded-md border border-[var(--kb-danger)]/30 bg-[var(--kb-danger)]/10 px-4 py-2.5 text-xs text-[var(--kb-danger)]"
                role="alert"
              >
                {loadError || lastError}{" "}
                <button className="underline" onClick={() => setRevision((n) => n + 1)}>
                  Retry
                </button>
              </div>
            )}

            {loading ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-8 h-[480px] animate-pulse rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)]" />
                <div className="lg:col-span-4 h-[480px] animate-pulse rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)]" />
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-12 items-start">
                {/* Primary 68% column */}
                <div className="min-w-0 lg:col-span-8">
                  {mainTab === "squads" && match && <Lineups m={match} />}
                  {mainTab === "info" && match && (
                    <section className="panel space-y-3 text-sm">
                      <h2 className="font-semibold">{match.title}</h2>
                      <p>
                        {match.venue} · {match.oversLimit} overs per side
                      </p>
                      <p>{match.teamA} bat first. Simulated lineups and results are fictional.</p>
                      <p>
                        Round {match.cycle} · {balls.length} deliveries recorded
                      </p>
                    </section>
                  )}
                  {mainTab === "commentary" && match && (
                    <>
                      <LiveFacts match={match} balls={balls} />
                      <BallTimeline key={match.cycle} balls={balls} ai={ai} />
                    </>
                  )}
                  {mainTab === "scorecard" && <ScorecardTable key={match?.cycle} balls={balls} />}
                  {mainTab === "analytics" && <AnalyticsCharts balls={balls} />}
                  {mainTab === "summary" && <InningsSummaryCard enabled={ai} summaries={summaries} />}
                </div>

                {/* Secondary 32% tabbed interaction rail */}
                <aside id="fan" className="min-w-0 scroll-mt-20 lg:col-span-4 space-y-3">
                  {offline ? (
                    <p className="panel">Reconnect to predict, chat and ask questions.</p>
                  ) : (
                    <>
                      <div
                        className="grid grid-cols-3 rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-1 text-xs font-medium"
                        role="tablist"
                        aria-label="Interaction panel"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={sideTab === "predict"}
                          onClick={() => setSideTab("predict")}
                          className={`rounded-md py-2 transition-colors ${
                            sideTab === "predict"
                              ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
                              : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                          }`}
                        >
                          Predict
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={sideTab === "chat"}
                          onClick={() => setSideTab("chat")}
                          className={`rounded-md py-2 transition-colors ${
                            sideTab === "chat"
                              ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
                              : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                          }`}
                        >
                          Chat
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={sideTab === "ask"}
                          onClick={() => setSideTab("ask")}
                          className={`rounded-md py-2 transition-colors ${
                            sideTab === "ask"
                              ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
                              : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                          }`}
                        >
                          Ask Match
                        </button>
                      </div>

                      {sideTab === "predict" && (
                        <PredictionPanel
                          key={match?.cycle}
                          match={match}
                          token={token}
                          leaderboard={leaderboard}
                          onRequireAuth={() => setAuthOpen(true)}
                        />
                      )}
                      {sideTab === "chat" && (
                        <ChatPanel
                          matchId={matchId}
                          token={token}
                          messages={chatMessages}
                          onRequireAuth={() => setAuthOpen(true)}
                        />
                      )}
                      {sideTab === "ask" && (
                        <AskMatchPanel
                          matchId={matchId}
                          token={token}
                          onRequireAuth={() => setAuthOpen(true)}
                        />
                      )}
                    </>
                  )}
                </aside>
              </div>
            )}
          </main>

          <footer className="border-t border-[var(--kb-border)] bg-[var(--kb-surface)] px-4 py-3 text-center text-xs text-[var(--kb-muted)]">
            Krikbuzz Live · Simulated cricket ·{" "}
            <Link href="/" className="underline">
              All matches
            </Link>
          </footer>
        </>
      )}
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} onAuthenticated={(t, u) => setSession(t, u)} />
    </div>
  );
}
