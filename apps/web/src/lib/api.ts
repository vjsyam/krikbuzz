export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL === "/"
    ? ""
    : process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";

export const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") || "ws://localhost:4000/ws";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    signal: AbortSignal.timeout(15000),
    ...options,
    headers,
    credentials: "include",
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const obj = (typeof data === "object" && data !== null ? data : {}) as {
      error?: string;
      code?: string;
      details?: unknown;
    };
    throw new ApiError(res.status, obj.error || `Request failed (${res.status})`, obj.code, obj.details);
  }

  return data as T;
}
