"use client";

import { useEffect, useRef } from "react";
import type { BallDTO, WsServerEvent } from "@krikbuzz/shared";
import { apiFetch, WS_BASE_URL } from "@/lib/api";
import { useMatchStore } from "@/store/useMatchStore";

/**
 * Connects to /ws?matchId=<id>&since=<lastSeq> with:
 * - Exponential backoff reconnect WITH jitter (prevents reconnect storms)
 * - Strict sequence deduplication (ignores seq <= lastSeq)
 * - Automatic REST gap repair if seq > lastSeq + 1
 */
export function useMatchSocket(matchId: string) {
  const retryRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const repairingRef = useRef(false);

  useEffect(() => {
    let disposed = false;

    const repairGap = async (sinceSeq: number) => {
      if (repairingRef.current) return;
      repairingRef.current = true;
      try {
        const res = await apiFetch<{ balls: BallDTO[] }>(
          `/api/matches/${encodeURIComponent(matchId)}/balls?since=${sinceSeq}`
        );
        const store = useMatchStore.getState();
        for (const ball of res.balls) {
          store.upsertBall(ball);
        }
      } catch {
        // Reconnect loop handles persistent connectivity errors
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
        retryRef.current = 0;
        useMatchStore.getState().setWsStatus("live", 0);
        useMatchStore.getState().setLastError(null);
      };

      ws.onmessage = (event) => {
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
            if (currentLast > 0 && payload.seq > currentLast + 1) {
              // Gap detected: repair from authoritative REST replay before advancing
              void repairGap(currentLast);
            }
            store.upsertBall(payload);
            break;
          }
          case "commentary":
            store.updateCommentary(payload.seq, payload.commentary);
            break;
          case "chat":
            store.addChatMessage(payload.message);
            break;
          case "leaderboard":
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
        if (disposed) return;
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

    return () => {
      disposed = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if (timerRef.current) clearTimeout(timerRef.current);
      socketRef.current?.close();
    };
  }, [matchId]);
}
