import { describe, expect, it } from "vitest";
import request from "supertest";
import { SignupSchema } from "@krikbuzz/shared";
import { createApp } from "../src/app.js";
import {
  buildSessionCookieHeader,
  hashPassword,
  signToken,
  toPublicUser,
  verifyPassword,
  verifyToken,
} from "../src/lib/auth.js";
import { moderateChatMessage } from "../src/ai/moderation.js";

describe("auth utilities & JWT hardening (M1)", () => {
  it("hashes and verifies passwords using Argon2id", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "StrongPass123!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword")).toBe(false);
  });

  it("signs and verifies JWT tokens with explicit issuer, audience, and role claim", () => {
    const token = signToken({
      id: "user-1",
      email: "fan@example.com",
      name: "Fan One",
      role: "FAN",
    });
    const decoded = verifyToken(token);
    expect(decoded.sub).toBe("user-1");
    expect(decoded.role).toBe("FAN");
    expect(decoded.iss).toBe("krikbuzz-live");
    expect(decoded.aud).toBe("krikbuzz-live-users");
  });

  it("rejects expired, tampered, and wrong-issuer/audience JWT tokens", () => {
    const expired = signToken(
      { id: "u1", email: "a@b.com", name: "A", role: "FAN" },
      { expiresIn: -10 }
    );
    expect(() => verifyToken(expired)).toThrow();

    const valid = signToken({ id: "u1", email: "a@b.com", name: "A", role: "FAN" });
    const tampered = `${valid.slice(0, -4)}XXXX`;
    expect(() => verifyToken(tampered)).toThrow();

    const wrongIss = signToken(
      { id: "u1", email: "a@b.com", name: "A", role: "FAN" },
      { issuer: "evil-issuer" }
    );
    expect(() => verifyToken(wrongIss)).toThrow();

    const wrongAud = signToken(
      { id: "u1", email: "a@b.com", name: "A", role: "FAN" },
      { audience: "other-app" }
    );
    expect(() => verifyToken(wrongAud)).toThrow();
  });

  it("excludes passwordHash from public user DTO", () => {
    const dto = toPublicUser({
      id: "u1",
      email: "fan@example.com",
      name: "Fan",
      role: "FAN",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect("passwordHash" in dto).toBe(false);
    expect(dto.email).toBe("fan@example.com");
  });

  it("strips privileged fields (role, isAdmin) during signup validation", () => {
    const parsed = SignupSchema.parse({
      email: "user@example.com",
      password: "StrongPassword123!",
      name: "Sneaky User",
      role: "ADMIN",
      isAdmin: true,
    }) as Record<string, unknown>;
    expect(parsed.role).toBeUndefined();
    expect(parsed.isAdmin).toBeUndefined();
  });

  it("builds HttpOnly SameSite=Lax session cookies", () => {
    const header = buildSessionCookieHeader("test-token");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Path=/");
  });
});

describe("chat moderation baseline (M5)", () => {
  it("blocks abusive content and allows clean cricket banter", async () => {
    expect((await moderateChatMessage("you are an absolute idiot asshole")).allowed).toBe(false);
    expect((await moderateChatMessage("I will kill you")).allowed).toBe(false);
    expect((await moderateChatMessage("What a cracking cover drive!")).allowed).toBe(true);
  });
});

describe("API contract, RBAC & CSRF enforcement", () => {
  const app = createApp();

  it("returns exact {\"status\":\"ok\"} on GET /api/health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("exposes GET /api/ready with database and redis checks", async () => {
    const res = await request(app).get("/api/ready");
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty("checks.database");
    expect(res.body).toHaveProperty("checks.redis");
  });

  it("rejects unauthenticated access to protected endpoints with 401", async () => {
    expect((await request(app).post("/api/matches/demo/predictions").send({})).status).toBe(401);
    expect((await request(app).post("/api/matches/demo/chat").send({ text: "hi" })).status).toBe(
      401
    );
    expect(
      (await request(app).post("/api/matches/demo/ask").send({ question: "score?" })).status
    ).toBe(401);
    expect((await request(app).post("/api/matches/demo/simulate").send({})).status).toBe(401);
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
  });

  it("rejects expired or tampered Bearer tokens with 401", async () => {
    const expired = signToken(
      { id: "u1", email: "a@b.com", name: "A", role: "FAN" },
      { expiresIn: -5 }
    );
    const res = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${expired}`)
      .send({ action: "start" });
    expect(res.status).toBe(401);
  });

  it("enforces ADMIN role on POST /api/matches/:id/simulate (M1)", async () => {
    const fanToken = signToken({
      id: "fan-1",
      email: "fan@krikbuzz.local",
      name: "Fan",
      role: "FAN",
    });

    const res = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ action: "start" });
    expect(res.status).toBe(403);
  });

  it("blocks cookie-authenticated mutations without allowed Origin (CSRF)", async () => {
    const fanToken = signToken({
      id: "fan-1",
      email: "fan@krikbuzz.local",
      name: "Fan",
      role: "FAN",
    });

    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Cookie", `kb_session=${encodeURIComponent(fanToken)}`)
      .set("Origin", "https://evil.example.com")
      .send({ innings: 1, over: 2, bucket: "6-10" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("CSRF_REJECTED");
  });

  it("clears session cookie on POST /api/auth/logout", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers["set-cookie"]?.[0]).toContain("Max-Age=0");
  });

  it("returns 400 on invalid signup payload", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "not-an-email", password: "123", name: "A" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
