"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { TopNav } from "@/components/TopNav";
import { useMatchStore } from "@/store/useMatchStore";

export default function ProfilePage() {
  const router = useRouter();
  const { user, setSession } = useMatchStore();

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setSession(null, null);
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto max-w-lg px-4 py-10">
        <div className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-6">
          <h1 className="text-lg font-semibold text-[var(--kb-text)]">Profile</h1>
          {user ? (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between border-b border-[var(--kb-border)] pb-2">
                <span className="text-[var(--kb-muted)]">Name</span>
                <span className="font-medium text-[var(--kb-text)]">{user.name}</span>
              </div>
              <div className="flex justify-between border-b border-[var(--kb-border)] pb-2">
                <span className="text-[var(--kb-muted)]">Email</span>
                <span className="font-medium text-[var(--kb-text)]">{user.email}</span>
              </div>
              <div className="flex justify-between border-b border-[var(--kb-border)] pb-2">
                <span className="text-[var(--kb-muted)]">Role</span>
                <span className="font-medium text-[var(--kb-text)]">{user.role}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="mt-4 h-10 w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-elevated)] text-sm font-medium text-[var(--kb-text)] hover:opacity-90"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-xs text-[var(--kb-muted)]">You are not signed in.</p>
              <Link
                href="/login"
                className="mt-3 inline-flex h-9 items-center rounded-md bg-[var(--kb-accent)] px-4 text-xs font-semibold text-[var(--kb-accent-fg)]"
              >
                Sign in
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
