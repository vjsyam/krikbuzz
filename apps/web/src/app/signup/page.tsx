"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import type { PublicUserDTO } from "@krikbuzz/shared";
import { apiFetch, ApiError } from "@/lib/api";
import { TopNav } from "@/components/TopNav";
import { useMatchStore } from "@/store/useMatchStore";

export default function SignupPage() {
  const router = useRouter();
  const setSession = useMatchStore((s) => s.setSession);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ token: string; user: PublicUserDTO }>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      setSession(res.token, res.user);
      const next = new URLSearchParams(window.location.search).get("next") ?? "/";
      router.push(/^\/(?:[\w-]+\/)*[\w-]*$/.test(next) ? next : "/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to create account");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--kb-bg)]">
      <TopNav />
      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-14">
        <div className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-6">
          <h1 className="text-lg font-semibold text-[var(--kb-text)]">Create fan account</h1>
          <p className="mt-1 text-xs text-[var(--kb-muted)]">
            Compete on over predictions and join live match chat.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="signup-name" className="mb-1 block text-xs font-medium text-[var(--kb-text)]">
                Display name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2 text-sm text-[var(--kb-text)] focus:border-[var(--kb-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="mb-1 block text-xs font-medium text-[var(--kb-text)]">
                Email
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2 text-sm text-[var(--kb-text)] focus:border-[var(--kb-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="mb-1 block text-xs font-medium text-[var(--kb-text)]"
              >
                Password (min 8 chars)
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2 pr-10 text-sm text-[var(--kb-text)] focus:border-[var(--kb-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p
                className="rounded-md border border-[var(--kb-danger)]/30 bg-[var(--kb-danger)]/10 px-3 py-2 text-xs text-[var(--kb-danger)]"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="h-10 w-full rounded-md bg-[var(--kb-accent)] text-sm font-semibold text-[var(--kb-accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-[var(--kb-muted)]">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-[var(--kb-accent)] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
