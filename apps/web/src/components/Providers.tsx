"use client";

import { apiFetch } from "@/lib/api";
import { useMatchStore } from "@/store/useMatchStore";
import type { PublicUserDTO } from "@krikbuzz/shared";
import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    let active = true;
    void apiFetch<{ user: PublicUserDTO | null }>("/api/auth/session")
      .then(({ user }) => {
        const store = useMatchStore.getState();
        if (active && !store.user) store.setSession(null, user);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
