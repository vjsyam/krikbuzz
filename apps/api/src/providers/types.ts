export type NormalizedMatchStatus =
  | "UPCOMING"
  | "LIVE"
  | "INNINGS_BREAK"
  | "STUMPS"
  | "DELAYED"
  | "INTERRUPTED"
  | "COMPLETED"
  | "ABANDONED"
  | "CANCELLED"
  | "UNKNOWN";

export type CricketCategory = "international" | "domestic" | "franchise" | "women" | "simulated";

export interface ProviderCapabilities {
  provider: "cricbuzz" | "ipl" | "simulator";
  configured: boolean;
  scoreSnapshots: boolean;
  structuredDeliveries: boolean;
  completeDeliveryHistory: boolean;
  squads: boolean;
  playingXI: boolean;
  fixtures: boolean;
  standings: boolean;
  reliablePredictionLocking: boolean;
  wicketDetection: boolean;
  providerPushEvents: boolean;
  reason?: string;
}

export interface NormalizedTeamScore {
  name: string;
  shortName: string;
  innings1?: { runs: number; wickets: number; overs: string };
  innings2?: { runs: number; wickets: number; overs: string };
}

export interface NormalizedMatchSummary {
  id: string;
  externalId: string;
  source: "cricbuzz" | "ipl" | "simulator";
  seriesName: string;
  matchDesc: string;
  format: string;
  category: CricketCategory;
  status: NormalizedMatchStatus;
  statusText: string;
  venue: string;
  startDateIso: string | null;
  teamA: NormalizedTeamScore;
  teamB: NormalizedTeamScore;
  freshness: "live" | "cached" | "stale" | "unavailable";
  fetchedAt: string;
}

export interface NormalizedProviderResult<T> {
  source: "cricbuzz" | "ipl" | "simulator";
  configured: boolean;
  available: boolean;
  stale: boolean;
  fetchedAt: string;
  message?: string;
  data: T;
}

export interface IplStandingRow {
  position: number;
  team: string;
  matches: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  netRunRate: string;
}

export interface IplWinnerRow {
  year: string;
  winner: string;
  runnerUp?: string;
  venue?: string;
}

export interface IplSquadMember {
  name: string;
  role: string;
}

export const IPL_FRANCHISE_CODES = [
  "csk",
  "mi",
  "rcb",
  "kkr",
  "srh",
  "dc",
  "pbks",
  "rr",
  "gt",
  "lsg",
] as const;

export type IplFranchiseCode = (typeof IPL_FRANCHISE_CODES)[number];
