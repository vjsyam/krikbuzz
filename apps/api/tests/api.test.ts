import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { hashPassword, verifyPassword, signToken, verifyToken } from "../src/lib/auth.js";
import { moderateChatMessage } from "../src/ai/moderation.js";

describe("auth utilities (M1)", () => {
  it("hashes and verifies passwords using Argon2id", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "StrongPass123!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword")).toBe(false);
  });

  it("signs and verifies JWT tokens with role claim", () => {
    const token = signToken({
      id: "user-1",
      email: "fan@example.com",
      name: "Fan One",
      role: "FAN",
    });
    const decoded = verifyToken(token);
    expect(decoded.sub).toBe("user-1");
    expect(decoded.role).toBe("FAN");
  });
});

describe("chat moderation baseline (M5)", () => {
  it("blocks abusive content and allows clean cricket banter", async () => {
    const abusive = await moderateChatMessage("you are an absolute idiot asshole");
    expect(abusive.allowed).toBe(false);

    const threat = await moderateChatMessage("I will kill you");
    expect(threat.allowed).toBe(false);

    const clean = await moderateChatMessage("What a cracking cover drive through extra cover!");
    expect(clean.allowed).toBe(true);
  });
});

describe("API contract & auth enforcement", () => {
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

  it("rejects unauthenticated access to protected endpoints", async () => {
    expect((await request(app).post("/api/matches/demo/predictions").send({})).status).toBe(401);
    expect((await request(app).post("/api/matches/demo/chat").send({ text: "hi" })).status).toBe(
      401
    );
    expect(
      (await request(app).post("/api/matches/demo/ask").send({ question: "score?" })).status
    ).toBe(401);
    expect((await request(app).post("/api/matches/demo/simulate").send({})).status).toBe(401);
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

  it("returns 400 on invalid signup payload", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "not-an-email", password: "123", name: "A" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
