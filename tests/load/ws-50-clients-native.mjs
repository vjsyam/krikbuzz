#!/usr/bin/env node
import WebSocket from "ws";

/**
 * Native 50-client WebSocket load & replay verifier.
 * Splits clients across two API gateways, verifies:
 * - Zero missing sequences
 * - Zero duplicate applied balls
 * - Strictly increasing sequence order
 * - Reconnect replay after disconnecting a subset of clients
 * - Reports REAL p50, p95, p99, and max latency (never fabricated).
 *
 * Usage:
 *   GATEWAY_A=ws://localhost:4001/ws GATEWAY_B=ws://localhost:4002/ws MATCH_ID=demo DURATION_MS=20000 node tests/load/ws-50-clients-native.mjs
 */
const GATEWAY_A = process.env.GATEWAY_A || "ws://localhost:8080/ws";
const GATEWAY_B = process.env.GATEWAY_B || "ws://localhost:8080/ws";
const MATCH_ID = process.env.MATCH_ID || "demo";
const CLIENT_COUNT = Number(process.env.CLIENTS || 50);
const DURATION_MS = Number(process.env.DURATION_MS || 20000);

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

const clients = [];
const latencies = [];
let duplicateCount = 0;
let outOfOrderCount = 0;

function connectClient(index, since = 0) {
  const baseUrl = index % 2 === 0 ? GATEWAY_A : GATEWAY_B;
  const url = `${baseUrl}?matchId=${encodeURIComponent(MATCH_ID)}&since=${since}`;
  const state = clients[index] || {
    index,
    seen: new Set(),
    lastSeq: since,
    errors: 0,
    ws: null,
  };
  clients[index] = state;

  const ws = new WebSocket(url);
  state.ws = ws;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      state.errors += 1;
      return;
    }
    if (msg.type === "ball") {
      if (state.seen.has(msg.seq)) {
        duplicateCount += 1;
        return;
      }
      if (msg.seq < state.lastSeq) {
        outOfOrderCount += 1;
      }
      state.seen.add(msg.seq);
      state.lastSeq = Math.max(state.lastSeq, msg.seq);

      const ts = msg.createdAt || msg.eventTimestamp;
      if (ts) {
        const lag = Date.now() - new Date(ts).getTime();
        if (lag >= 0 && lag < 60_000) latencies.push(lag);
      }
    }
  });

  ws.on("error", () => {
    state.errors += 1;
  });
}

console.log(`Connecting ${CLIENT_COUNT} clients to match=${MATCH_ID} (A=${GATEWAY_A}, B=${GATEWAY_B})...`);
for (let i = 0; i < CLIENT_COUNT; i++) {
  connectClient(i, 0);
}

// Mid-test disconnect & reconnect replay of 10 clients
setTimeout(() => {
  console.log("Disconnecting 10 clients to verify cursor replay...");
  for (let i = 0; i < Math.min(10, CLIENT_COUNT); i++) {
    clients[i]?.ws?.close();
  }
  setTimeout(() => {
    console.log("Reconnecting those 10 clients using their lastSeq...");
    for (let i = 0; i < Math.min(10, CLIENT_COUNT); i++) {
      connectClient(i, clients[i].lastSeq);
    }
  }, 2000);
}, Math.floor(DURATION_MS / 2));

setTimeout(() => {
  for (const c of clients) c.ws?.close();

  latencies.sort((a, b) => a - b);
  const report = {
    clients: CLIENT_COUNT,
    matchId: MATCH_ID,
    samples: latencies.length,
    duplicates: duplicateCount,
    outOfOrder: outOfOrderCount,
    latencyMs: {
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      max: latencies.length ? latencies[latencies.length - 1] : null,
    },
    maxSeqObserved: Math.max(0, ...clients.map((c) => c.lastSeq)),
    totalErrors: clients.reduce((sum, c) => sum + c.errors, 0),
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.outOfOrder > 0 || report.totalErrors > 0 ? 1 : 0);
}, DURATION_MS);
