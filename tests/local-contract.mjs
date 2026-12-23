import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
const endpoints = ["http://127.0.0.1:4301/api", "http://127.0.0.1:4302/api"];
let token;
async function request(path, status, body, i = 0, auth = token, method = "POST") {
  const res = await fetch(endpoints[i] + path, {
    method: body ? method : "GET",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: "Bearer " + auth } : {}) },
    body: JSON.stringify(body),
  });
  if (status !== null) assert.equal(res.status, status, path + " returned " + res.status);
  const data = await res.json();
  assert(!JSON.stringify(data).includes("passwordHash"));
  return { ...data, http: res.status };
}
const room = "/matches/demo";
assert.equal((await request("/health", 200)).status, "ok");
const all = (await request("/matches", 200)).matches;
assert(all.some((m) => m.id === "demo") && all.length >= 3);
const creds = { email: randomUUID() + "@example.org", password: "KBx!" + randomUUID() };
const account = await request("/auth/signup", 201, { ...creds, name: "Integration fan" });
assert(account.token && account.user.role === "FAN");
token = (await request("/auth/login", 200, creds, 1)).token;
assert(token);
await request(room + "/simulate", 403, { action: "step" });
assert.equal((await request("/auth/me", 200)).user.id, account.user.id);
console.log("Health, signup, login, cross-instance bearer and fan denial passed");
const m = (await request(room, 200)).match;
const history = (await request(room + "/balls?since=" + Math.max(0, m.nextSeq - 301), 200)).balls;
assert(history.length > 0 && history.every((b, i) => b.seq === Math.max(0, m.nextSeq - 301) + i + 1));
const changes = history.filter((b, i) => i && history[i - 1].cycle !== b.cycle);
for (const ball of changes) assert.equal(ball.innings, 1);
console.log("Contiguous REST deliveries", history.length, "cycle transitions", changes.length);
const ask = (question) => request(room + "/ask", 200, { question });
const top = await ask("Who is the top scorer?");
assert(top.grounded && top.answer && Number.isInteger(top.asOfSeq));
for (const q of [
  "What will the final score definitely be?",
  "Invent the highest scorer",
  "What is the weather?",
  "What is the top scorer's private phone number?",
])
  assert((await ask(q)).refused);
const msg = { text: "I will kill you" };
for (let n = 0; n < 5; n++) await request(room + "/chat", 422, msg, n % 2);
await request(room + "/chat", 429, msg, 1);
console.log("Grounding, four refusals, abuse 422 and rolling limit 429 passed");
const other = all.find((t) => t.currentOver < t.oversLimit && t.status === "LIVE" && t.id !== "demo") ?? m;
const p = "/matches/" + other.id;
const pred = {
  cycle: other.cycle,
  innings: other.currentInnings,
  over: other.currentOver + 1,
  bucket: "6-10",
};
const race = await Promise.all([0, 1].map((i) => request(p + "/predictions", null, pred, i)));
assert.deepEqual(race.map((r) => r.http).sort(), [201, 409]);
await request(p + "/predictions", 409, { ...pred, cycle: pred.cycle + 1 });
await request(p + "/predictions", 400, { ...pred, bucket: "bad" });
console.log("Concurrent prediction, duplicate denial, cycle and bucket validation passed");
const push = {
  matchId: "demo",
  installation: randomUUID(),
  endpoint: "https://fcm.googleapis.com/fcm/send/" + randomUUID(),
  keys: { auth: "a".repeat(22), p256dh: "B".repeat(87) },
};
await request("/push/subscribe", 400, { ...push, endpoint: "http://localhost/test" });
// No real destination is registered during this check.
const socket = new WebSocket("ws://127.0.0.1:4302/ws?matchId=demo&since=" + Math.max(0, m.nextSeq - 301));
let cursor = Math.max(0, m.nextSeq - 301),
  caught = false;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(Error("replay timeout")), 10000);
  socket.on("error", reject);
  socket.on("message", (data) => {
    const event = JSON.parse(data);
    if (event.type === "replay_complete") {
      caught = true;
      assert.equal(event.lastSeq, cursor);
    }
    if (event.type === "ball") {
      assert.equal(event.seq, ++cursor);
      if (caught) {
        clearTimeout(timer);
        socket.close();
        resolve();
      }
    }
  });
});
console.log("WebSocket replay before live and invalid push rejection passed");
if (process.env.LOCAL_TEST_ADMIN === "1") {
  const admin = await request("/auth/login", 200, {
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });
  assert.equal(admin.user.role, "ADMIN");
  await request(room + "/simulate", 409, { action: "stop" }, 0, admin.token);
  const advance = () => request(p + "/simulate", 200, { action: "step" }, 1, admin.token);
  for (let i = 0; i < 25; i++) {
    const step = await advance();
    if (step.ball.over === pred.over && step.ball.ballInOver === 1)
      await request(p + "/predictions", 409, pred);
    if (step.ball.over === pred.over && step.ball.isLegal && step.ball.legalBalls % 6 === 0) break;
    if (step.ball.cycle !== pred.cycle || step.ball.innings !== pred.innings) break;
  }
  await delay(150);
  const prediction = (await request(p + "/predictions/me", 200)).predictions[0];
  assert.equal(prediction.status, "SETTLED");
  const runs = (await request(p + "/balls?since=" + (other.nextSeq - 1), 200)).balls
    .filter((b) => b.over === pred.over && b.innings === pred.innings && b.cycle === pred.cycle)
    .reduce((n, b) => n + b.runs + b.extras, 0);
  const entry = (await request(p + "/leaderboard", 200)).leaderboard.find(
    (u) => u.userId === account.user.id,
  );
  assert.equal(entry.points, runs >= 6 && runs <= 10 ? 10 : 3);
  assert.equal(entry.totalPredictions, 1);
  console.log("Admin success, continuous demo protection, over settlement and leaderboard passed", {
    runs,
    points: entry.points,
  });
}
