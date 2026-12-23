"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Trophy, User } from "lucide-react";
import { useMatchStore } from "@/store/useMatchStore";
import { ThemeToggle } from "./ThemeToggle";

export function TopNav() {
  const pathname = usePathname();
  const user = useMatchStore((s) => s.user);

  const linkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
      active
        ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
        : "text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
    }`;

  return (
    <nav
      className="sticky top-0 z-40 border-b border-[var(--kb-border)] bg-[var(--kb-surface)]"
      aria-label="Primary navigation"
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 focus:outline-none focus:ring-2 focus:ring-[var(--kb-accent)] rounded"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--kb-accent)] text-xs font-extrabold text-[var(--kb-accent-fg)]">
              K
            </span>
            <span className="text-sm font-semibold tracking-tight text-[var(--kb-text)] sm:text-base">
              Krikbuzz Live
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            <Link href="/" className={linkClass(pathname === "/" || pathname.startsWith("/matches"))}>
              Matches
            </Link>
            <Link href="/ipl" className={linkClass(pathname.startsWith("/ipl"))}>
              IPL
            </Link>
            <Link href="/leaderboard" className={linkClass(pathname === "/leaderboard")}>
              <Trophy className="h-3.5 w-3.5" />
              Leaderboard
            </Link>
            <Link href="/following" className={linkClass(pathname === "/following")}>
              Following
            </Link>
            {user?.role === "ADMIN" && (
              <Link href="/admin" className={linkClass(pathname === "/admin")}>
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link
              href="/profile"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-3 text-xs font-medium text-[var(--kb-text)] hover:bg-[var(--kb-elevated)]"
            >
              <User className="h-3.5 w-3.5" />
              <span className="max-w-[96px] truncate">{user.name}</span>
            </Link>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(pathname || "/")}`}
              className="inline-flex h-9 items-center rounded-md bg-[var(--kb-accent)] px-3 text-xs font-semibold text-[var(--kb-accent-fg)] hover:opacity-90"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
