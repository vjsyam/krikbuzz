import type { BallDTO, MatchDTO } from "@krikbuzz/shared";

const CACHE_KEY_PREFIX = "krikbuzz:offline:v1:";

export interface OfflineMatchSnapshot {
  match: MatchDTO;
  balls: BallDTO[];
  savedAt: string;
}

export function saveOfflineSnapshot(matchId: string, snapshot: OfflineMatchSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${CACHE_KEY_PREFIX}${matchId}`,
      JSON.stringify({
        match: snapshot.match,
        balls: snapshot.balls.slice(-60),
        savedAt: snapshot.savedAt,
      })
    );
  } catch {
    // Quota exceeded or private browsing mode
  }
}

export function loadOfflineSnapshot(matchId: string): OfflineMatchSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineMatchSnapshot;
  } catch {
    return null;
  }
}
