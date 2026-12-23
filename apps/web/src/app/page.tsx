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
import { loadOfflineSnapshot, saveOfflineSnapshot } from "@/lib/offlineCache";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { useMatchStore } from "@/store/useMatchStore";
import { ScoreHeader } from "@/components/ScoreHeader";
import { TopNav } from "@/components/TopNav";
import { ScorecardTable } from "@/components/ScorecardTable";
import { BallTimeline } from "@/components/BallTimeline";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { PredictionPanel } from "@/components/PredictionPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { AskMatchPanel } from "@/components/AskMatchPanel";
import { InningsSummaryCard } from "@/components/InningsSummaryCard";
import { AuthDialog } from "@/components/AuthDialog";
import { OfflineBanner } from "@/components/OfflineBanner";

const MATCH_ID = "demo";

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

  const [authOpen, setAuthOpen] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  // Register Service Worker for offline PWA (B2) & Web Push (B1)
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  // Initial hydration from REST API (with offline snapshot fallback)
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
        const cached = loadOfflineSnapshot(MATCH_ID);
        if (cached) {
          setMatch(cached.match);
          setBalls(cached.balls);
          setCachedAt(cached.savedAt);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Could not reach Krikbuzz Live API. Start the backend server or check your connection."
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

  // Persist scorecard snapshot for offline PWA viewing (B2)
  useEffect(() => {
    if (match && balls.length > 0) {
      saveOfflineSnapshot(MATCH_ID, {
        match,
        balls,
        savedAt: new Date().toISOString(),
      });
    }
  }, [match, balls]);

  // Connect live WebSocket stream with ordered replay-before-live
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
        {
          method: "POST",
          body: JSON.stringify({ action, intervalMs: 2000 }),
        },
        token
      );
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Simulator action failed");
    } finally {
      setSimBusy(false);
    }
  };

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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        {(loadError || lastError) && (
          <div
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
            role="alert"
          >
            {loadError || lastError}
          </div>
        )}

        {loading ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-5">
              <div className="h-72 animate-pulse rounded-xl border border-stadium-border bg-stadium-surface" />
              <div className="h-64 animate-pulse rounded-xl border border-stadium-border bg-stadium-surface" />
            </div>
            <div className="lg:col-span-4 space-y-5">
              <div className="h-64 animate-pulse rounded-xl border border-stadium-border bg-stadium-surface" />
              <div className="h-80 animate-pulse rounded-xl border border-stadium-border bg-stadium-surface" />
            </div>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-5">
              <BallTimeline balls={balls} />
              <ScorecardTable balls={balls} />
              <AnalyticsCharts balls={balls} />
              <div className="grid gap-5 md:grid-cols-2">
                <AskMatchPanel
                  matchId={MATCH_ID}
                  token={token}
                  onRequireAuth={() => setAuthOpen(true)}
                />
                <InningsSummaryCard summaries={summaries} />
              </div>
            </div>

            <aside className="lg:col-span-4 space-y-5">
              <PredictionPanel
                match={match}
                token={token}
                leaderboard={leaderboard}
                onRequireAuth={() => setAuthOpen(true)}
              />
              <ChatPanel
                matchId={MATCH_ID}
                token={token}
                messages={chatMessages}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-stadium-border px-4 py-4 text-center text-xs text-stadium-muted">
        Krikbuzz Live · PostgreSQL source of truth · Redis Pub/Sub multi-instance fan-out ·
        Transactional outbox
      </footer>

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onAuthenticated={(t, u) => setSession(t, u)}
      />
    </div>
  );
}
