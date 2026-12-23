import type { Server as HttpServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { ExtraType, WsServerEvent } from "@krikbuzz/shared";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { redisSub } from "../lib/redis.js";
import { toBallDTO } from "../services/matchService.js";

interface ClientState {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  buffer: WsServerEvent[];
  alive: boolean;
}

const clientsByMatch = new Map<string, Set<ClientState>>();
let redisSubscribed = false;

function sendJson(ws: WebSocket, event: WsServerEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

function forwardToClient(client: ClientState, event: WsServerEvent): void {
  if (client.replaying) {
    client.buffer.push(event);
    return;
  }

  if (event.type === "ball") {
    if (event.seq <= client.lastSentSeq) {
      return; // Deduplicate already replayed ball
    }
    client.lastSentSeq = event.seq;
  }

  sendJson(client.ws, event);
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
      logger.warn({ channel }, "Received malformed JSON on Redis pub/sub channel");
      return;
    }

    for (const client of clients) {
      forwardToClient(client, event);
    }
  });

  await redisSub.psubscribe("krikbuzz:match:*");
  logger.info("Subscribed to Redis pattern krikbuzz:match:* for WebSocket fan-out");
}

function addClient(client: ClientState): void {
  let set = clientsByMatch.get(client.matchId);
  if (!set) {
    set = new Set();
    clientsByMatch.set(client.matchId, set);
  }
  set.add(client);
}

function removeClient(client: ClientState): void {
  const set = clientsByMatch.get(client.matchId);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) {
    clientsByMatch.delete(client.matchId);
  }
}

export async function attachWebSocketServer(server: HttpServer): Promise<WebSocketServer> {
  await ensureRedisPatternSubscription();

  const wss = new WebSocketServer({ server, path: "/ws" });

  // Heartbeat to prune dead sockets cleanly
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
  }, 30000);
  pingInterval.unref();

  wss.on("close", () => {
    clearInterval(pingInterval);
  });

  wss.on("connection", async (ws, req) => {
    const requestUrl = new URL(req.url ?? "/ws", "http://localhost");
    const matchId = requestUrl.searchParams.get("matchId")?.trim() || "demo";
    const sinceRaw = requestUrl.searchParams.get("since") ?? "0";
    const sinceParsed = Number.parseInt(sinceRaw, 10);
    const since = Number.isFinite(sinceParsed) && sinceParsed >= 0 ? sinceParsed : 0;

    const client: ClientState = {
      ws,
      matchId,
      lastSentSeq: since,
      replaying: true,
      buffer: [],
      alive: true,
    };

    // Register immediately so live Redis events during DB replay are buffered, never dropped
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
        // Ignore non-JSON pings
      }
    });

    ws.on("close", () => {
      removeClient(client);
    });

    ws.on("error", () => {
      removeClient(client);
    });

    try {
      // Replay every missed ball in strictly ascending seq order before live events
      const missedBalls = await prisma.ball.findMany({
        where: { matchId, seq: { gt: since } },
        orderBy: { seq: "asc" },
      });

      for (const row of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        const dto = toBallDTO({
          ...row,
          extraType: row.extraType as ExtraType,
        });
        sendJson(ws, dto);
        if (dto.seq > client.lastSentSeq) {
          client.lastSentSeq = dto.seq;
        }
      }

      sendJson(ws, {
        type: "replay_complete",
        matchId,
        lastSeq: client.lastSentSeq,
        replayed: missedBalls.length,
      });

      // Drain buffered live events that arrived during replay, deduplicating by seq
      const pending = client.buffer.splice(0, client.buffer.length);
      pending.sort((a, b) => {
        if (a.type === "ball" && b.type === "ball") return a.seq - b.seq;
        return 0;
      });
      client.replaying = false;

      for (const event of pending) {
        forwardToClient(client, event);
      }
    } catch (err) {
      logger.error(
        { err: err instanceof Error ? err.message : String(err), matchId, since },
        "Failed to replay missed balls on WebSocket connect"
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

  logger.info("WebSocket server attached at /ws");
  return wss;
}
