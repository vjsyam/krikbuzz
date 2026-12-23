export type ProviderId = "cricbuzz" | "cricketdata" | "simulator";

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
  provider: ProviderId;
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
  source: ProviderId;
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

export interface DiscoveredSeries {
  seriesId: string;
  name: string;
  season: string | null;
  startDateIso: string | null;
  endDateIso: string | null;
  source: ProviderId;
}

export interface NormalizedProviderResult<T> {
  source: ProviderId;
  configured: boolean;
  available: boolean;
  stale: boolean;
  fetchedAt: string;
  message?: string;
  data: T;
}
