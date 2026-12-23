import WebSocket from "ws";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
const gateways = [
  process.env.GATEWAY_A || "ws://127.0.0.1:4301/ws",
  process.env.GATEWAY_B || "ws://127.0.0.1:4302/ws",
];
const api = process.env.BENCH_API || "http://127.0.0.1:4301";
const match = "demo";
const count = 100;
const cursor = async () => (await (await fetch(api + "/api/matches/demo")).json()).match.nextSeq - 1;
const start = await cursor();
const clients = Array.from({ length: 50 }, (_, i) => ({
  i,
  seq: start,
  ready: false,
  log: new Map(),
  errors: 0,
}));
const began = Date.now();
const cpu = process.cpuUsage();
let duplicates = 0,
  unordered = 0,
  connections = 0;
function connect(c) {
  const ws = new WebSocket(gateways[c.i % 2] + "?matchId=" + match + "&since=" + c.seq);
  c.ws = ws;
  c.ready = false;
  ws.on("error", () => c.errors++);
  ws.on("open", () => connections++);
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    if (m.type === "error") c.errors++;
    if (m.type === "replay_complete") {
      if (c.reconnect) c.recovery = Date.now() - c.reconnect;
      c.ready = true;
    }
    if (m.type !== "ball") return;
    if (!Number.isInteger(m.seq) || m.matchId !== match) {
      c.errors++;
      return;
    }
    if (c.log.has(m.seq)) {
      duplicates++;
      return;
    }
    if (m.seq !== c.seq + 1) unordered++;
    c.seq = m.seq;
    c.log.set(m.seq, { ts: Date.parse(m.createdAt), received: Date.now(), replay: !c.ready });
  });
}
clients.forEach(connect);
const until = async (condition, ms) => {
  const end = Date.now() + ms;
  while (!condition() && Date.now() < end) await delay(20);
  return Boolean(condition());
};
const ready = await until(() => clients.every((c) => c.ready), 15000);
const baseline = await cursor();
const last = baseline + count;
if (ready && (await until(() => clients.every((c) => c.seq >= baseline + 30), 110000))) {
  for (const c of clients.slice(0, 10)) {
    c.ready = false;
    c.ws.close();
  }
  await until(() => clients[25].seq >= baseline + 35, 20000);
  for (const c of clients.slice(0, 10)) {
    c.reconnect = Date.now();
    connect(c);
  }
  await until(() => clients.every((c) => c.seq >= last), 225000);
}
clients.forEach((c) => c.ws.close());
const final = await cursor();
const records = clients.map((c) =>
  Array.from({ length: count }, (_, j) => c.log.get(baseline + j + 1) ?? null),
);
const events = records.flat().filter(Boolean);
const lag = events
  .filter((e) => !e.replay)
  .map((e) => e.received - e.ts)
  .sort((a, b) => a - b);
const quantile = (q) => lag[Math.max(0, Math.ceil(q * lag.length) - 1)] ?? null;
const missing = count * 50 - events.length;
const errors = clients.reduce((s, c) => s + c.errors, 0);
const recovery = clients
  .slice(0, 10)
  .map((c, i) => ({ client: i, ms: c.recovery, balls: records[i].filter((e) => e?.replay).length }));
const times = records[25].filter(Boolean).map((r) => r.ts);
const report = {
  test: "demo",
  started: new Date(began),
  durationMs: Date.now() - began,
  gateways: gateways.map((g) => new URL(g).host),
  baseline,
  last,
  generated: Math.min(count, final - baseline),
  ready,
  connections,
  clients: 50,
  expected: 5000,
  received: events.length,
  missing,
  duplicates,
  unordered,
  errors,
  liveSamples: lag.length,
  recovery,
  maxBallIntervalMs: Math.max(0, ...times.slice(1).map((t, i) => t - times[i])),
  latencyMs: {
    min: quantile(0),
    median: quantile(0.5),
    p95: quantile(0.95),
    p99: quantile(0.99),
    max: quantile(1),
  },
  driverCpuMicros: process.cpuUsage(cpu),
  driverRss: process.memoryUsage().rss,
};
report.pass =
  ready &&
  !missing &&
  !duplicates &&
  !unordered &&
  !errors &&
  recovery.every((r) => r.balls >= 2 && r.ms != null) &&
  lag.length > 0 &&
  lag.every((n) => Number.isFinite(n) && n >= 0 && n < 1000) &&
  report.maxBallIntervalMs <= 3000;
console.log(JSON.stringify(report));
writeFileSync(
  process.env.BENCH_REPORT || "benchmark.json",
  JSON.stringify({ report, records }, null, 0) + "\n",
);
process.exitCode = report.pass ? 0 : 1;
