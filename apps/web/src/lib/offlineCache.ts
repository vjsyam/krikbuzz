import type { BallDTO, MatchDTO } from "@krikbuzz/shared";

const DB_NAME = "krikbuzz-offline-db";
const DB_VERSION = 1;
const STORE_NAME = "snapshots";
const FALLBACK_PREFIX = "krikbuzz:offline:v1:";

export interface OfflineMatchSnapshot {
  match: MatchDTO;
  balls: BallDTO[];
  cursor: number;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Persists the verified match snapshot, recent balls, and matching sequence cursor
 * together atomically in IndexedDB so a cursor is never stored ahead of its score.
 */
export async function saveOfflineSnapshot(
  matchId: string,
  snapshot: Omit<OfflineMatchSnapshot, "cursor">
): Promise<void> {
  if (typeof window === "undefined") return;
  const trimmedBalls = snapshot.balls.slice(-120);
  const cursor = trimmedBalls.length > 0 ? trimmedBalls[trimmedBalls.length - 1]!.seq : 0;
  const record: OfflineMatchSnapshot = {
    match: snapshot.match,
    balls: trimmedBalls,
    cursor,
    savedAt: snapshot.savedAt,
  };

  try {
    if ("indexedDB" in window) {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record, matchId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    }
  } catch {
    // Fall back to localStorage below
  }

  try {
    window.localStorage.setItem(`${FALLBACK_PREFIX}${matchId}`, JSON.stringify(record));
  } catch {
    // Quota exceeded or private mode
  }
}

export function loadOfflineSnapshot(matchId: string): OfflineMatchSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineMatchSnapshot;
  } catch {
    return null;
  }
}

export async function loadOfflineSnapshotAsync(
  matchId: string
): Promise<OfflineMatchSnapshot | null> {
  if (typeof window === "undefined") return null;
  try {
    if ("indexedDB" in window) {
      const db = await openDb();
      const result = await new Promise<OfflineMatchSnapshot | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(matchId);
        req.onsuccess = () => resolve(req.result as OfflineMatchSnapshot | undefined);
        req.onerror = () => reject(req.error);
      });
      if (result) return result;
    }
  } catch {
    // Fall back to localStorage
  }
  return loadOfflineSnapshot(matchId);
}
