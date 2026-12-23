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

const MATCH_ID = "demo";

type MainTab = "commentary" | "scorecard" | "analytics" | "summary";
type SideTab = "predict" | "chat" | "ask";

export default function MatchCentrePage() {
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

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const [matchRes, ballsRes, lbRes, chatRes, sumRes] = await Promise.all([
          apiFetch<{ match: MatchDTO }>(`/api/matches/${MATCH_ID}`),
          apiFetch<{ balls: BallDTO[] }>(`/api/matches/${MATCH_ID}/balls?since=0`),
          apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>(`/api/matches/${MATCH_ID}/leaderboard`),
          apiFetch<{ messages: ChatMessageDTO[] }>(`/api/matches/${MATCH_ID}/chat`),
          apiFetch<{ summaries: InningsSummaryDTO[] }>(`/api/matches/${MATCH_ID}/summary`),
        ]);
        if (cancelled) return;
        setMatch(matchRes.match);
        setBalls(ballsRes.balls);
        setLeaderboard(lbRes.leaderboard);
        setChatMessages(chatRes.messages);
        setSummaries(sumRes.summaries);
        setLoadError(null);
        setCachedAt(null);
      } catch (err) {
        if (cancelled) return;
        const cached = await loadOfflineSnapshotAsync(MATCH_ID);
        if (cached) {
          setMatch(cached.match);
          setBalls(cached.balls);
          setCachedAt(cached.savedAt);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Could not reach Krikbuzz Live API. Check your connection."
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
  }, [setBalls, setChatMessages, setLeaderboard, setMatch, setSummaries]);

  useEffect(() => {
    if (match && balls.length > 0) {
      void saveOfflineSnapshot(MATCH_ID, {
        match,
        balls,
        savedAt: new Date().toISOString(),
      });
    }
  }, [match, balls]);

  useMatchSocket(MATCH_ID);

  const handleSimulate = async (action: "start" | "stop" | "step") => {
    if (!token) {
      setAuthOpen(true);
      return;
    }
    setSimBusy(true);
    try {
      await apiFetch(
        `/api/matches/${MATCH_ID}/simulate`,
        { method: "POST", body: JSON.stringify({ action, intervalMs: 2000 }) },
        token
      );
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
      <ScoreHeader
        match={match}
        wsStatus={wsStatus}
        reconnectingAttempt={reconnectingAttempt}
        user={user}
        simBusy={simBusy}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => setSession(null, null)}
        onSimulate={(action) => void handleSimulate(action)}
      />

      {/* Clean horizontal match tab bar */}
      <div className="border-b border-[var(--kb-border)] bg-[var(--kb-surface)]">
        <div className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 sm:px-6" role="tablist" aria-label="Match sections">
          <button type="button" role="tab" aria-selected={mainTab === "commentary"} onClick={() => setMainTab("commentary")} className={tabBtn(mainTab === "commentary")}>
            Commentary
          </button>
          <button type="button" role="tab" aria-selected={mainTab === "scorecard"} onClick={() => setMainTab("scorecard")} className={tabBtn(mainTab === "scorecard")}>
            Scorecard
          </button>
          <button type="button" role="tab" aria-selected={mainTab === "analytics"} onClick={() => setMainTab("analytics")} className={tabBtn(mainTab === "analytics")}>
            Analytics
          </button>
          <button type="button" role="tab" aria-selected={mainTab === "summary"} onClick={() => setMainTab("summary")} className={tabBtn(mainTab === "summary")}>
            Innings summary
          </button>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        {(loadError || lastError) && (
          <div
            className="mb-4 rounded-md border border-[var(--kb-danger)]/30 bg-[var(--kb-danger)]/10 px-4 py-2.5 text-xs text-[var(--kb-danger)]"
            role="alert"
          >
            {loadError || lastError}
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
            <div className="lg:col-span-8">
              {mainTab === "commentary" && <BallTimeline balls={balls} />}
              {mainTab === "scorecard" && <ScorecardTable balls={balls} />}
              {mainTab === "analytics" && <AnalyticsCharts balls={balls} />}
              {mainTab === "summary" && <InningsSummaryCard summaries={summaries} />}
            </div>

            {/* Secondary 32% tabbed interaction rail */}
            <aside className="lg:col-span-4 space-y-3">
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
                  match={match}
                  token={token}
                  leaderboard={leaderboard}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
              {sideTab === "chat" && (
                <ChatPanel
                  matchId={MATCH_ID}
                  token={token}
                  messages={chatMessages}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
              {sideTab === "ask" && (
                <AskMatchPanel
                  matchId={MATCH_ID}
                  token={token}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-[var(--kb-border)] bg-[var(--kb-surface)] px-4 py-3 text-center text-xs text-[var(--kb-muted)]">
        Krikbuzz Live · Simulated demo match · PostgreSQL + Redis Pub/Sub + Native WebSockets
      </footer>

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onAuthenticated={(t, u) => setSession(t, u)}
      />
    </div>
  );
}
