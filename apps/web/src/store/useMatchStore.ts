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

const SESSION_KEY = "krikbuzz:session:v1";

function loadInitialSession(): { token: string | null; user: PublicUserDTO | null } {
  if (typeof window === "undefined") return { token: null, user: null };
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return { token: null, user: null };
    return JSON.parse(raw) as { token: string | null; user: PublicUserDTO | null };
  } catch {
    return { token: null, user: null };
  }
}

export const useMatchStore = create<MatchStoreState>((set) => ({
  ...loadInitialSession(),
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
    if (typeof window !== "undefined") {
      if (token && user) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    }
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
      const existingIdx = state.balls.findIndex((b) => b.seq === ball.seq);
      let nextBalls: BallDTO[];
      if (existingIdx >= 0) {
        nextBalls = [...state.balls];
        nextBalls[existingIdx] = ball;
      } else {
        nextBalls = [...state.balls, ball].sort((a, b) => a.seq - b.seq);
      }

      const nextMatch: MatchDTO | null = state.match
        ? {
            ...state.match,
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
        balls: nextBalls,
        lastSeq: Math.max(state.lastSeq, ball.seq),
        match: nextMatch,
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
