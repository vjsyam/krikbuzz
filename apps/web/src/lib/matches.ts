import { useQuery } from "@tanstack/react-query";
import type { MatchDTO } from "@krikbuzz/shared";
import { apiFetch } from "./api";

export function simulationResult(m: MatchDTO) {
  if (m.status === "COMPLETED" && m.target !== null) {
    const margin = m.target - 1 - m.totalRuns;
    if (!margin) return "Match tied";
    const wickets = 10 - m.totalWickets;
    return margin > 0
      ? m.teamA + " won by " + margin + (margin === 1 ? " run" : " runs")
      : m.teamB + " won by " + wickets + (wickets === 1 ? " wicket" : " wickets");
  }
  if (m.target !== null) {
    return (
      m.teamB + " need " + (m.target - m.totalRuns) + " from " + (m.oversLimit * 6 - m.legalBalls) + " balls"
    );
  }
  return m.nextSeq === 1 ? "Waiting for the first delivery" : "First innings";
}

export function useSimulations() {
  return useQuery({
    queryKey: ["simulations"],
    queryFn: () => apiFetch<{ matches: MatchDTO[] }>("/api/matches"),
    refetchInterval: 3000,
    retry: false,
  });
}
