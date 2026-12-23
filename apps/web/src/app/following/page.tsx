"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TopNav } from "@/components/TopNav";
import { loadFollowedIds, toggleFollowedId } from "@/lib/following";

export default function FollowingPage() {
  const [followed, setFollowed] = useState<string[]>([]);

  useEffect(() => {
    setFollowed(loadFollowedIds());
  }, []);

  const handleUnfollow = (id: string) => {
    setFollowed(toggleFollowedId(id));
  };

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto max-w-[960px] px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <h1 className="text-xl font-semibold text-[var(--kb-text)]">Following</h1>
            <p className="text-xs text-[var(--kb-muted)]">
              Your followed matches stored locally on this device
            </p>
          </div>
          <Link href="/" className="text-xs font-medium text-[var(--kb-muted)] hover:text-[var(--kb-text)]">
            Browse matches
          </Link>
        </div>

        <section className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] overflow-hidden">
          {followed.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium text-[var(--kb-text)]">No followed matches yet</p>
              <p className="mt-1 text-xs text-[var(--kb-muted)]">
                Follow the demo match or any live fixture from the matches page.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex h-9 items-center rounded-md bg-[var(--kb-accent)] px-4 text-xs font-medium text-[var(--kb-accent-fg)]"
              >
                Explore matches
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--kb-border)]">
              {followed.map((id) => (
                <li key={id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <Link
                    href={`/matches/${encodeURIComponent(id)}`}
                    className="font-medium text-[var(--kb-text)] hover:underline"
                  >
                    {id === "demo" ? "Always-live simulated demo (demo)" : id}
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleUnfollow(id)}
                    className="rounded-md border border-[var(--kb-border)] px-2.5 py-1 text-xs text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                  >
                    Unfollow
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
