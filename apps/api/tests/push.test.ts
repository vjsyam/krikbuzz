import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { signToken } from "../src/lib/auth.js";
import { supportedPush } from "../src/services/pushService.js";

const app = createApp();
const fanToken = signToken({ id: "u1", email: "fan@test.dev", name: "Fan", role: "FAN" });

describe("Web Push endpoints & validation", () => {
  it("allows only trusted HTTPS browser push hosts", () => {
    expect(supportedPush("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(supportedPush("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(supportedPush("https://web.push.apple.com/abc")).toBe(true);
    expect(supportedPush("https://wns2-bl2p.notify.windows.com/w/?token=abc")).toBe(true);
    expect(supportedPush("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(supportedPush("https://evil.example.com/push")).toBe(false);
  });

  it("exposes GET /api/push/public-key without requiring auth", async () => {
    const res = await request(app).get("/api/push/public-key");
    expect(res.status).toBe(200);
    expect(typeof res.body.configured).toBe("boolean");
    expect("publicKey" in res.body).toBe(true);
  });

  it("enforces ADMIN role on POST /api/push/test", async () => {
    const unauth = await request(app).post("/api/push/test").send({ matchId: "demo" });
    expect(unauth.status).toBe(401);

    const fan = await request(app)
      .post("/api/push/test")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ matchId: "demo" });
    expect(fan.status).toBe(403);
  });
});
