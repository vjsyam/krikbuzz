import { create } from "zustand";
import type {
  BallDTO,
  ChatMessageDTO,
  InningsSummaryDTO,
  LeaderboardEntryDTO,
  MatchDTO,
  PublicUserDTO,
} from "@krikbuzz/shared";

export type WsConnectionStatus = "connecting" | "live" | "reconnecting" | "offline" | "error";

interface MatchStoreState {
  token: string | null;
  user: PublicUserDTO | null;
  match: MatchDTO | null;
  balls: BallDTO[];
  lastSeq: number;
  chatMessages: ChatMessageDTO[];
  leaderboard: LeaderboardEntryDTO[];
  summaries: InningsSummaryDTO[];
  wsStatus: WsConnectionStatus;
  reconnectingAttempt: number;
  lastError: string | null;
  setSession: (token: string | null, user: PublicUserDTO | null) => void;
  setMatch: (match: MatchDTO | null) => void;
  upsertBall: (ball: BallDTO) => void;
  setBalls: (balls: BallDTO[]) => void;
  updateCommentary: (seq: number, commentary: string) => void;
  setChatMessages: (messages: ChatMessageDTO[]) => void;
  addChatMessage: (message: ChatMessageDTO) => void;
  setLeaderboard: (entries: LeaderboardEntryDTO[]) => void;
  setSummaries: (summaries: InningsSummaryDTO[]) => void;
  upsertSummary: (summary: InningsSummaryDTO) => void;
  setWsStatus: (status: WsConnectionStatus, attempt?: number) => void;
  setLastError: (error: string | null) => void;
}

/**
 * Session token is NOT persisted in localStorage (XSS-safe).
 * Browser sessions are restored via the HttpOnly SameSite cookie against GET /api/auth/me.
 */
export const useMatchStore = create<MatchStoreState>((set) => ({
  token: null,
  user: null,
  match: null,
  balls: [],
  lastSeq: 0,
  chatMessages: [],
  leaderboard: [],
  summaries: [],
  wsStatus: "connecting",
  reconnectingAttempt: 0,
  lastError: null,

  setSession: (token, user) => {
    set({ token, user });
  },

  setMatch: (match) => set({ match }),

  setBalls: (balls) => {
    const sorted = [...balls].sort((a, b) => a.seq - b.seq);
    const lastSeq = sorted.length > 0 ? sorted[sorted.length - 1]!.seq : 0;
    set({ balls: sorted, lastSeq });
  },

  upsertBall: (ball) =>
    set((state) => {
      if (ball.matchId !== state.match?.id || ball.seq <= state.lastSeq) return state;
      const reset = state.balls.length > 0 && state.balls[0]?.cycle !== ball.cycle;
      const nextBalls = reset ? [ball] : [...state.balls, ball];
      const nextMatch: MatchDTO | null = state.match
        ? {
            ...state.match,
            cycle: ball.cycle,
            cycleStart: reset ? ball.seq : state.match.cycleStart,
            status: "LIVE",
            currentInnings: ball.innings,
            currentOver: Math.floor(ball.legalBalls / 6) + 1,
            currentLegalBall: ball.legalBalls % 6,
            totalRuns: ball.totalRuns,
            totalWickets: ball.totalWickets,
            legalBalls: ball.legalBalls,
            overs: ball.overs,
            runRate: ball.runRate,
            nextSeq: Math.max(state.match.nextSeq, ball.seq + 1),
          }
        : state.match;

      return {
        ...(reset ? { leaderboard: [], summaries: [] } : {}),
        balls: nextBalls,
        lastSeq: Math.max(state.lastSeq, ball.seq),
        match: state.match.nextSeq > ball.seq + 1 ? state.match : (ball.matchSnapshot ?? nextMatch),
      };
    }),

  updateCommentary: (seq, commentary) =>
    set((state) => ({
      balls: state.balls.map((b) => (b.seq === seq ? { ...b, commentary } : b)),
    })),

  setChatMessages: (messages) => set({ chatMessages: messages }),

  addChatMessage: (message) =>
    set((state) => {
      if (state.chatMessages.some((m) => m.id === message.id)) return state;
      return { chatMessages: [...state.chatMessages.slice(-99), message] };
    }),

  setLeaderboard: (entries) => set({ leaderboard: entries }),

  setSummaries: (summaries) => set({ summaries }),

  upsertSummary: (summary) =>
    set((state) => {
      if ("cycle" in summary && summary.cycle !== state.match?.cycle) return state;
      const idx = state.summaries.findIndex((s) => s.innings === summary.innings);
      if (idx >= 0) {
        const next = [...state.summaries];
        next[idx] = summary;
        return { summaries: next };
      }
      return { summaries: [...state.summaries, summary].sort((a, b) => a.innings - b.innings) };
    }),

  setWsStatus: (wsStatus, attempt = 0) => set({ wsStatus, reconnectingAttempt: attempt }),

  setLastError: (lastError) => set({ lastError }),
}));
