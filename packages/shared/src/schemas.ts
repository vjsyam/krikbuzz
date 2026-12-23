import { z } from "zod";
import { PredictionBucketSchema } from "./predictions.js";

export const UserRoleSchema = z.enum(["FAN", "ADMIN"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SignupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(2).max(80),
});
export type SignupInput = z.infer<typeof SignupSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const ExtraTypeSchema = z.enum(["NONE", "WIDE", "NO_BALL", "BYE", "LEG_BYE"]);

export const CreatePredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: PredictionBucketSchema,
  cycle: z.number().int().positive().optional(),
});
export type CreatePredictionInput = z.infer<typeof CreatePredictionSchema>;

export const CreateChatSchema = z.object({
  text: z.string().trim().min(1).max(300),
});
export type CreateChatInput = z.infer<typeof CreateChatSchema>;

export const AskMatchSchema = z.object({
  question: z.string().trim().min(2).max(500),
});
export type AskMatchInput = z.infer<typeof AskMatchSchema>;

export const SimulateSchema = z.object({
  action: z.enum(["start", "stop", "step", "reset_status", "new_cycle"]).optional().default("start"),
  intervalMs: z.number().int().min(250).max(15000).optional().default(2000),
  balls: z.number().int().min(1).max(120).optional(),
});
export type SimulateInput = z.infer<typeof SimulateSchema>;

export const PushSubscriptionSchema = z.object({
  installation: z.string().uuid().optional(),
  matchId: z.string().min(1).max(100),
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});
export type PushSubscriptionInput = z.infer<typeof PushSubscriptionSchema>;

export interface PublicUserDTO {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface MatchDTO {
  cycle: number;
  cycleStart: number;
  striker: number;
  partner: number;
  freeHit: boolean;
  squads?: string[][];
  id: string;
  slug: string;
  title: string;
  teamA: string;
  teamB: string;
  venue: string;
  oversLimit: number;
  status: "SCHEDULED" | "LIVE" | "INNINGS_BREAK" | "COMPLETED";
  currentInnings: number;
  currentOver: number;
  currentLegalBall: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  nextSeq: number;
  updatedAt: string;
  simulationRunning?: boolean;
}

export interface BallDTO {
  cycle: number;
  nonStriker?: string | null;
  freeHit?: boolean;
  matchSnapshot?: MatchDTO;
  type: "ball";
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";
  isWicket: boolean;
  wicketType: string | null;
  batter: string;
  bowler: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  commentary: string | null;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  userId: string;
  userName: string;
  points: number;
  correctCount: number;
  adjacentCount: number;
  totalPredictions: number;
  accuracy: number;
  rank: number;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface InningsSummaryDTO {
  cycle: number;
  innings: number;
  highlights: [string, string, string];
  model: string;
  generatedAt: string;
}

export type WsServerEvent =
  | BallDTO
  | { type: "commentary"; matchId: string; seq: number; commentary: string }
  | { type: "chat"; matchId: string; message: ChatMessageDTO }
  | { type: "leaderboard"; matchId: string; cycle?: number; entries: LeaderboardEntryDTO[] }
  | {
      type: "prediction_lock";
      matchId: string;
      innings: number;
      over: number;
      lockedCount: number;
    }
  | { type: "summary"; matchId: string; summary: InningsSummaryDTO }
  | { type: "replay_complete"; matchId: string; lastSeq: number; replayed: number }
  | { type: "pong"; ts: number }
  | { type: "error"; code: string; message: string };
