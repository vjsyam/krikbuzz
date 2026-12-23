const FOLLOW_KEY = "krikbuzz:following:v1";

export function loadFollowedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FOLLOW_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toggleFollowedId(matchId: string): string[] {
  const current = new Set(loadFollowedIds());
  if (current.has(matchId)) {
    current.delete(matchId);
  } else {
    current.add(matchId);
  }
  const next = Array.from(current);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(FOLLOW_KEY, JSON.stringify(next));
  }
  return next;
}
