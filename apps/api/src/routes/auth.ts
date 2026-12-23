import { Router, type Request, type Response, type NextFunction } from "express";
import { LoginSchema, SignupSchema } from "@krikbuzz/shared";
import {
  buildSessionCookieHeader,
  clearSessionCookieHeader,
  hashPassword,
  signToken,
  toPublicUser,
  verifyPassword,
} from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { checkRollingRateLimit } from "../lib/rateLimit.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";

export const authRouter = Router();

/**
 * Distributed Redis rate limiting for auth endpoints (15 requests / 60s per IP).
 */
async function authRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    next();
    return;
  }
  try {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const rate = await checkRollingRateLimit({
      key: `ratelimit:auth:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(Math.ceil(rate.retryAfterMs / 1000)));
      next(new HttpError(429, "Too many authentication attempts", "RATE_LIMITED"));
      return;
    }
    next();
  } catch {
    // Allow auth to proceed if Redis is temporarily unavailable
    next();
  }
}

authRouter.post("/auth/signup", authRateLimit, async (req, res, next) => {
  try {
    // Zod object strips unknown privileged fields (role, isAdmin, etc.)
    const input = SignupSchema.parse(req.body);
    const email = input.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new HttpError(409, "An account with this email already exists", "EMAIL_EXISTS");
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email,
        name: input.name.trim(),
        passwordHash,
        role: "FAN", // Server-enforced; public signup can never create an ADMIN
      },
    });

    const publicUser = toPublicUser(user);
    const token = signToken(publicUser);
    res.setHeader("Set-Cookie", buildSessionCookieHeader(token));
    res.status(201).json({ token, user: publicUser });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/auth/login", authRateLimit, async (req, res, next) => {
  try {
    const input = LoginSchema.parse(req.body);
    const email = input.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const publicUser = toPublicUser(user);
    const token = signToken(publicUser);
    res.setHeader("Set-Cookie", buildSessionCookieHeader(token));
    res.status(200).json({ token, user: publicUser });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/auth/logout", (_req, res) => {
  res.setHeader("Set-Cookie", clearSessionCookieHeader());
  res.status(200).json({ ok: true });
});

authRouter.get("/auth/session", optionalAuth, async (req, res, next) => {
  try {
    const user = req.user && (await prisma.user.findUnique({ where: { id: req.user.id } }));
    res.set("Cache-Control", "private, no-store").json({ user: user ? toPublicUser(user) : null });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      throw new HttpError(404, "User not found", "USER_NOT_FOUND");
    }
    res.status(200).json({ user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});
