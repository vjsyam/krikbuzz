"use client";

import { useEffect, useRef } from "react";
import type {
  ChatMessageDTO,
  LeaderboardEntryDTO,
  InningsSummaryDTO,
  BallDTO,
  WsServerEvent,
} from "@krikbuzz/shared";
import { apiFetch, WS_BASE_URL } from "@/lib/api";
import { useMatchStore } from "@/store/useMatchStore";

/**
 * Connects to /ws?matchId=<id>&since=<lastSeq> with:
 * - Exponential backoff reconnect WITH jitter (prevents reconnect storms)
 * - Strict sequence deduplication (ignores seq <= lastSeq)
 * - Automatic REST gap repair if seq > lastSeq + 1
 */
export function useMatchSocket(matchId: string, enabled: boolean) {
  const retryRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const repairingRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    const refresh = async () => {
      const res = await apiFetch<{ match: import("@krikbuzz/shared").MatchDTO; simulationRunning: boolean }>(
        "/api/matches/" + encodeURIComponent(matchId),
      );
      const current = useMatchStore.getState();
      if (!disposed && current.match?.id === matchId && res.match.nextSeq >= current.match.nextSeq) {
        current.setMatch({ ...res.match, simulationRunning: res.simulationRunning });
      }
    };

    const refreshPanels = async () => {
      const cycle = useMatchStore.getState().match?.cycle;
      const base = "/api/matches/" + encodeURIComponent(matchId);
      const [board, chat, summary] = await Promise.all([
        apiFetch<{ cycle: number; leaderboard: LeaderboardEntryDTO[] }>(base + "/leaderboard").catch(
          () => null,
        ),
        apiFetch<{ messages: ChatMessageDTO[] }>(base + "/chat").catch(() => null),
        apiFetch<{ summaries: InningsSummaryDTO[] }>(base + "/summary?cycle=" + cycle).catch(() => null),
      ]);
      const current = useMatchStore.getState();
      if (disposed || current.match?.id !== matchId || cycle !== current.match.cycle) return;
      if (board && board.cycle === cycle) current.setLeaderboard(board.leaderboard);
      if (chat)
        current.setChatMessages(
          Array.from(new Map([...chat.messages, ...current.chatMessages].map((m) => [m.id, m])).values())
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(-100),
        );
      summary?.summaries.forEach(current.upsertSummary);
    };
    const repairGap = async (sinceSeq: number) => {
      if (repairingRef.current) return;
      repairingRef.current = true;
      try {
        const res = await apiFetch<{ balls: BallDTO[] }>(
          `/api/matches/${encodeURIComponent(matchId)}/balls?since=${sinceSeq}`,
        );
        if (disposed) return;
        const store = useMatchStore.getState();
        for (const ball of res.balls) {
          store.upsertBall(ball);
        }
      } catch {
        if (!disposed) socketRef.current?.close();
      } finally {
        repairingRef.current = false;
      }
    };

    const connect = () => {
      if (disposed) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        useMatchStore.getState().setWsStatus("offline", retryRef.current);
        return;
      }

      const since = useMatchStore.getState().lastSeq;
      useMatchStore
        .getState()
        .setWsStatus(retryRef.current === 0 ? "connecting" : "reconnecting", retryRef.current);

      const url = `${WS_BASE_URL}?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (disposed || socketRef.current !== ws) return;
        retryRef.current = 0;

        useMatchStore.getState().setLastError(null);
      };

      ws.onmessage = (event) => {
        if (disposed || socketRef.current !== ws) return;
        let payload: WsServerEvent;
        try {
          payload = JSON.parse(String(event.data)) as WsServerEvent;
        } catch {
          return;
        }

        const store = useMatchStore.getState();
        switch (payload.type) {
          case "ball": {
            const currentLast = store.lastSeq;
            if (payload.seq <= currentLast) {
              return; // Ignore duplicate outbox / replay delivery
            }
            if (payload.seq > currentLast + 1) {
              // Gap detected: repair from authoritative REST replay before advancing
              void repairGap(currentLast).then(() => {
                if (!disposed && useMatchStore.getState().lastSeq < payload.seq) ws.close();
              });
              return;
            }
            store.upsertBall(payload);
            break;
          }
          case "replay_complete":
            store.setWsStatus("live", 0);
            void refresh()
              .then(refreshPanels)
              .catch(() => undefined);
            break;
          case "commentary":
            store.updateCommentary(payload.seq, payload.commentary);
            break;
          case "chat":
            store.addChatMessage(payload.message);
            break;
          case "leaderboard":
            if (!("cycle" in payload) || store.match?.cycle === payload.cycle)
              store.setLeaderboard(payload.entries);
            break;
          case "summary":
            store.upsertSummary(payload.summary);
            break;
          case "error":
            store.setLastError(payload.message);
            break;
          default:
            break;
        }
      };

      ws.onerror = () => {
        if (!disposed) {
          useMatchStore.getState().setWsStatus("error", retryRef.current);
        }
      };

      ws.onclose = () => {
        if (disposed || ws !== socketRef.current || !navigator.onLine) return;
        const attempt = retryRef.current + 1;
        retryRef.current = attempt;
        const baseDelay = Math.min(1000 * 2 ** Math.min(attempt - 1, 4), 15_000);
        const jitter = Math.floor(Math.random() * 500);
        useMatchStore.getState().setWsStatus("reconnecting", attempt);
        timerRef.current = setTimeout(connect, baseDelay + jitter);
      };
    };

    const handleOnline = () => {
      retryRef.current = 0;
      if (timerRef.current) clearTimeout(timerRef.current);
      connect();
    };

    const handleOffline = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      socketRef.current?.close();
      useMatchStore.getState().setWsStatus("offline", retryRef.current);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    connect();
    const poll = setInterval(() => {
      if (navigator.onLine) void refresh().catch(() => undefined);
    }, 15000);

    return () => {
      clearInterval(poll);
      disposed = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if (timerRef.current) clearTimeout(timerRef.current);
      socketRef.current?.close();
    };
  }, [matchId, enabled]);
}
