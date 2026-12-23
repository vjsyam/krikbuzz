import argon2 from "argon2";
import jwt from "jsonwebtoken";
import type { PublicUserDTO, UserRole } from "@krikbuzz/shared";
import { env } from "../config/env.js";

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  iss?: string;
  aud?: string | string[];
}

export const JWT_ALGORITHM: jwt.Algorithm = "HS256";

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

export function signToken(
  user: Pick<PublicUserDTO, "id" | "email" | "name" | "role">,
  overrides?: { expiresIn?: jwt.SignOptions["expiresIn"]; issuer?: string; audience?: string }
): string {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: overrides?.expiresIn ?? (env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"]),
    issuer: overrides?.issuer ?? env.JWT_ISSUER,
    audience: overrides?.audience ?? env.JWT_AUDIENCE,
  });
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: [JWT_ALGORITHM],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  if (typeof decoded !== "object" || decoded === null || typeof decoded.sub !== "string") {
    throw new Error("Invalid token payload");
  }
  return decoded as JwtPayload;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function buildSessionCookieHeader(token: string): string {
  const isProd = env.NODE_ENV === "production";
  const attributes = [
    `${env.COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    isProd ? "SameSite=None" : "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isProd) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}

export function clearSessionCookieHeader(): string {
  const isProd = env.NODE_ENV === "production";
  const attributes = [
    `${env.COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    isProd ? "SameSite=None" : "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProd) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}

export function toPublicUser(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}): PublicUserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
