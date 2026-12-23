import type { Server as HttpServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { ExtraType, WsServerEvent } from "@krikbuzz/shared";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { redisSub } from "../lib/redis.js";
import { toBallDTO } from "../services/matchService.js";

const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_REPLAY_BUFFER = 2000;
const MAX_BUFFERED_AMOUNT = 1024 * 1024; // 1 MiB slow-consumer threshold
const MAX_SINCE_VALUE = 2_147_483_647;
const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

interface BufferedEvent {
  event: WsServerEvent;
  serialized: string;
}

interface ClientState {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  buffer: BufferedEvent[];
  alive: boolean;
}

const clientsByMatch = new Map<string, Set<ClientState>>();
let redisSubscribed = false;

function sendRaw(client: ClientState, serialized: string): boolean {
  if (client.ws.readyState !== WebSocket.OPEN) return false;
  if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
    logger.warn(
      { matchId: client.matchId, bufferedAmount: client.ws.bufferedAmount },
      "Disconnecting slow WebSocket consumer; client will recover via cursor replay",
    );
    removeClient(client);
    client.ws.close(1013, "Slow consumer backpressure");
    return false;
  }
  client.ws.send(serialized);
  return true;
}

function sendJson(ws: WebSocket, event: WsServerEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

/**
 * Only `ball` events advance the durable replay cursor (`lastSentSeq`).
 * Commentary, chat, leaderboard, and other events never advance `lastSentSeq`.
 */
function forwardToClient(client: ClientState, event: WsServerEvent, serialized: string): void {
  if (client.replaying) {
    if (client.buffer.length >= MAX_REPLAY_BUFFER) {
      logger.warn(
        { matchId: client.matchId },
        "Replay buffer overflow; disconnecting client for clean cursor reconnect",
      );
      removeClient(client);
      client.ws.close(1013, "Replay buffer exceeded");
      return;
    }
    client.buffer.push({ event, serialized });
    return;
  }

  if (event.type === "ball") {
    if (event.seq <= client.lastSentSeq) {
      return; // Deduplicate duplicate outbox/PubSub publication
    }
    if (event.seq > client.lastSentSeq + 1) {
      // Never advance past a missing row if two concurrent outbox batches race.
      void reconcileActiveMatches();
      return;
    }
    if (sendRaw(client, serialized)) {
      client.lastSentSeq = event.seq;
    }
    return;
  }

  sendRaw(client, serialized);
}

function addClient(client: ClientState): void {
  let set = clientsByMatch.get(client.matchId);
  if (!set) {
    set = new Set();
    clientsByMatch.set(client.matchId, set);
  }
  set.add(client);
}

/**
 * Number of active WebSocket viewers subscribed to a match on this instance.
 * Used to avoid burning free-tier AI commentary quota when nobody is watching.
 */
export function getMatchClientCount(matchId: string): number {
  return clientsByMatch.get(matchId)?.size ?? 0;
}

function removeClient(client: ClientState): void {
  const set = clientsByMatch.get(client.matchId);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) {
    clientsByMatch.delete(client.matchId);
  }
}

async function ensureRedisPatternSubscription(): Promise<void> {
  if (redisSubscribed) return;
  redisSubscribed = true;

  redisSub.on("pmessage", (_pattern, channel, rawMessage) => {
    const prefix = "krikbuzz:match:";
    if (!channel.startsWith(prefix)) return;
    const matchId = channel.slice(prefix.length);

    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    let event: WsServerEvent;
    try {
      event = JSON.parse(rawMessage) as WsServerEvent;
    } catch {
      logger.warn({ channel }, "Malformed JSON on Redis pub/sub channel");
      return;
    }

    // Serialize once per gateway for all local subscribed clients
    for (const client of clients) {
      forwardToClient(client, event, rawMessage);
    }
  });

  // Re-reconcile missed Pub/Sub events after Redis reconnect
  redisSub.on("ready", () => {
    void reconcileActiveMatches();
  });

  await redisSub.psubscribe("krikbuzz:match:*");
  logger.info("Subscribed to Redis pattern krikbuzz:match:* for WebSocket fan-out");
}

/**
 * Repairs any missed Redis Pub/Sub ball events from PostgreSQL durable history,
 * even when no subsequent live event arrives.
 */
async function reconcileActiveMatches(): Promise<void> {
  for (const [matchId, clients] of clientsByMatch.entries()) {
    if (clients.size === 0) continue;
    let minCursor = Number.POSITIVE_INFINITY;
    for (const client of clients) {
      if (!client.replaying && client.lastSentSeq < minCursor) {
        minCursor = client.lastSentSeq;
      }
    }
    if (!Number.isFinite(minCursor)) continue;

    try {
      const missed = await prisma.ball.findMany({
        where: { matchId, seq: { gt: minCursor } },
        take: 250,
        orderBy: { seq: "asc" },
      });
      if (missed.length === 0) continue;

      for (const row of missed) {
        const dto = toBallDTO({ ...row, extraType: row.extraType as ExtraType });
        const serialized = JSON.stringify(dto);
        for (const client of clients) {
          if (!client.replaying && dto.seq > client.lastSentSeq) {
            if (sendRaw(client, serialized)) {
              client.lastSentSeq = dto.seq;
            }
          }
        }
      }
    } catch {
      // Logged only at debug/warn to avoid noisy loops if DB is briefly unreachable
    }
  }
}

export async function attachWebSocketServer(server: HttpServer): Promise<WebSocketServer> {
  await ensureRedisPatternSubscription();

  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: MAX_PAYLOAD_BYTES,
  });

  // Heartbeat to prune dead sockets
  const pingInterval = setInterval(() => {
    for (const set of clientsByMatch.values()) {
      for (const client of set) {
        if (!client.alive) {
          removeClient(client);
          client.ws.terminate();
          continue;
        }
        client.alive = false;
        client.ws.ping();
      }
    }
  }, 30_000);
  pingInterval.unref();

  // Periodic durable reconciliation against PostgreSQL
  const reconcileInterval = setInterval(() => {
    void reconcileActiveMatches();
  }, 5_000);
  reconcileInterval.unref();

  wss.on("close", () => {
    clearInterval(pingInterval);
    clearInterval(reconcileInterval);
  });

  wss.on("connection", async (ws, req) => {
    const requestUrl = new URL(req.url ?? "/ws", "http://localhost");
    const matchId = requestUrl.searchParams.get("matchId")?.trim() || "";
    const sinceRaw = requestUrl.searchParams.get("since") ?? "0";

    if (!MATCH_ID_PATTERN.test(matchId)) {
      sendJson(ws, { type: "error", code: "INVALID_MATCH_ID", message: "Invalid matchId" });
      ws.close(1008, "Invalid matchId");
      return;
    }

    if (!/^\d+$/.test(sinceRaw)) {
      sendJson(ws, {
        type: "error",
        code: "INVALID_CURSOR",
        message: "since must be a non-negative integer",
      });
      ws.close(1008, "Invalid cursor");
      return;
    }

    const since = Number.parseInt(sinceRaw, 10);
    if (!Number.isSafeInteger(since) || since < 0 || since > MAX_SINCE_VALUE) {
      sendJson(ws, {
        type: "error",
        code: "INVALID_CURSOR",
        message: "since cursor is out of valid range",
      });
      ws.close(1008, "Cursor out of range");
      return;
    }

    const client: ClientState = {
      ws,
      matchId,
      lastSentSeq: since,
      replaying: true,
      buffer: [],
      alive: true,
    };

    // Step 1: Register in replaying state BEFORE querying DB so zero live events are missed
    addClient(client);

    ws.on("pong", () => {
      client.alive = true;
    });

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString()) as { type?: string };
        if (msg.type === "ping") {
          sendJson(ws, { type: "pong", ts: Date.now() });
        }
      } catch {
        // Ignore malformed client pings
      }
    });

    ws.on("close", () => removeClient(client));
    ws.on("error", () => removeClient(client));

    try {
      // Step 2: Capture durable DB high-watermark
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true, nextSeq: true },
      });

      if (!match) {
        sendJson(ws, { type: "error", code: "MATCH_NOT_FOUND", message: "Match not found" });
        removeClient(client);
        ws.close(1008, "Match not found");
        return;
      }

      const watermark = Math.max(0, match.nextSeq - 1);

      // Step 3: Replay every committed ball with since < seq <= watermark in ascending order
      let replayed = 0;
      while (client.lastSentSeq < watermark && ws.readyState === WebSocket.OPEN) {
        const page = await prisma.ball.findMany({
          where: { matchId, seq: { gt: client.lastSentSeq, lte: watermark } },
          orderBy: { seq: "asc" },
          take: 250,
        });
        if (!page.length) throw new Error("Missing replay range");
        for (const row of page) {
          if (row.seq !== client.lastSentSeq + 1) throw new Error("Missing delivery");
          if (!sendRaw(client, JSON.stringify(toBallDTO(row)))) return;
          client.lastSentSeq = row.seq;
          replayed++;
        }
      }
      sendJson(ws, {
        type: "replay_complete",
        matchId,
        lastSeq: client.lastSentSeq,
        replayed,
      });

      // Step 4–6: Drain buffered live events in strictly increasing sequence order, deduping
      const pending = client.buffer.splice(0, client.buffer.length);
      pending.sort((a, b) => {
        if (a.event.type === "ball" && b.event.type === "ball") {
          return a.event.seq - b.event.seq;
        }
        return 0;
      });
      client.replaying = false;

      for (const item of pending) {
        forwardToClient(client, item.event, item.serialized);
      }
    } catch (err) {
      logger.error(
        {
          errorCategory: "WS_REPLAY",
          matchId,
          since,
          err: err instanceof Error ? err.message : String(err),
        },
        "Failed to replay missed balls on WebSocket connect",
      );
      sendJson(ws, {
        type: "error",
        code: "REPLAY_FAILED",
        message: "Failed to replay missed deliveries",
      });
      removeClient(client);
      ws.close(1011, "Replay failed");
    }
  });

  logger.info("WebSocket gateway attached at /ws");
  return wss;
}
