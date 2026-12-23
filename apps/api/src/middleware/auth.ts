import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { parseCookies, verifyToken } from "../lib/auth.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authSource?: "bearer" | "cookie";
    }
  }
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getAllowedOrigins(): string[] {
  if (env.CORS_ORIGIN === "*") return ["*"];
  return env.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean);
}

function isOriginAllowed(req: Request): boolean {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const allowed = getAllowedOrigins();
  if (allowed.includes("*")) return true;

  if (typeof originHeader === "string" && originHeader.length > 0) {
    return allowed.includes(originHeader);
  }
  if (typeof refererHeader === "string" && refererHeader.length > 0) {
    try {
      const origin = new URL(refererHeader).origin;
      return allowed.includes(origin);
    } catch {
      return false;
    }
  }
  return false;
}

function extractAuthToken(req: Request): { token: string; source: "bearer" | "cookie" } | null {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    if (token.length > 0) {
      return { token, source: "bearer" };
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[env.COOKIE_NAME];
  if (cookieToken && cookieToken.length > 0) {
    return { token: cookieToken, source: "cookie" };
  }

  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    res.status(401).json({ error: "Authentication required", code: "UNAUTHENTICATED" });
    return;
  }

  // CSRF protection for cookie-authenticated mutating requests
  if (extracted.source === "cookie" && MUTATING_METHODS.has(req.method) && !isOriginAllowed(req)) {
    res.status(403).json({ error: "CSRF origin check failed", code: "CSRF_REJECTED" });
    return;
  }

  try {
    const payload = verifyToken(extracted.token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
    req.authSource = extracted.source;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token", code: "INVALID_TOKEN" });
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const extracted = extractAuthToken(req);
  if (extracted) {
    try {
      const payload = verifyToken(extracted.token);
      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
      };
      req.authSource = extracted.source;
    } catch {
      // Ignore invalid optional token on public routes
    }
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== "ADMIN") {
      res.status(403).json({ error: "Admin role required", code: "FORBIDDEN" });
      return;
    }
    next();
  });
}
