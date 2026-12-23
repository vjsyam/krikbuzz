"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Radio, Shield, Trophy, User } from "lucide-react";
import { useMatchStore } from "@/store/useMatchStore";
import { ThemeToggle } from "./ThemeToggle";

export function TopNav() {
  const pathname = usePathname();
  const user = useMatchStore((s) => s.user);

  const isLive = pathname === "/" || pathname.startsWith("/matches");
  const isLeaderboard = pathname === "/leaderboard";
  const isAdmin = pathname === "/admin";
  const isProfile = pathname === "/profile";

  const desktopLink = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
      active
        ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
        : "text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-elevated)]/60"
    }`;

  const mobileLink = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-[11px] font-medium transition-colors duration-150 ${
      active ? "text-[var(--kb-accent)]" : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
    }`;

  return (
    <>
      <nav
        className="sticky top-0 z-40 border-b border-[var(--kb-border)] bg-[var(--kb-surface)]"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="shrink-0 whitespace-nowrap rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kb-accent)]"
            >
              <span className="text-[17px] font-semibold tracking-tight text-[var(--kb-text)]">
                Krikbuzz
              </span>{" "}
              <span className="text-[17px] font-medium tracking-tight text-[var(--kb-accent)]">
                Live
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-1">
              <Link href="/matches/demo" className={desktopLink(isLive)}>
                Live Match
              </Link>
              <Link href="/leaderboard" className={desktopLink(isLeaderboard)}>
                Leaderboard
              </Link>
              {user?.role === "ADMIN" && (
                <Link href="/admin" className={desktopLink(isAdmin)}>
                  <Shield className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Admin
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {user ? (
              <Link
                href="/profile"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-3 text-xs font-medium text-[var(--kb-text)] hover:bg-[var(--kb-elevated)] transition-colors duration-150"
              >
                <User className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span className="max-w-[72px] sm:max-w-[112px] truncate">{user.name}</span>
              </Link>
            ) : (
              <Link
                href={`/login?next=${encodeURIComponent(pathname || "/")}`}
                className="inline-flex h-9 items-center rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-3 text-xs font-medium text-[var(--kb-text)] hover:bg-[var(--kb-elevated)] transition-colors duration-150"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex md:hidden border-t border-[var(--kb-border)] bg-[var(--kb-surface)] pb-[env(safe-area-inset-bottom)]"
      >
        <Link href="/matches/demo" className={mobileLink(isLive)}>
          <Radio className="h-4 w-4" strokeWidth={1.5} />
          Live
        </Link>
        <Link href="/leaderboard" className={mobileLink(isLeaderboard)}>
          <Trophy className="h-4 w-4" strokeWidth={1.5} />
          Leaderboard
        </Link>
        {user?.role === "ADMIN" && (
          <Link href="/admin" className={mobileLink(isAdmin)}>
            <Shield className="h-4 w-4" strokeWidth={1.5} />
            Admin
          </Link>
        )}
        <Link href={user ? "/profile" : "/login"} className={mobileLink(isProfile)}>
          <User className="h-4 w-4" strokeWidth={1.5} />
          {user ? "Profile" : "Sign in"}
        </Link>
      </nav>
    </>
  );
}
