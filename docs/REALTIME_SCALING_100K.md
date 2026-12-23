# Scaling Krikbuzz Live to 100,000 Concurrent Fans

This document analyzes what happens when scaling from 50 clients (2 API gateways) to **100,000 concurrent WebSocket fans**, and identifies the first likely bottlenecks.

## First Likely Bottlenecks

1. **Single-node OS File Descriptors & Ephemeral Ports**
   - Default Linux limits (`ulimit -n 1024`) fail immediately past ~1k sockets.
   - Mitigation: Raise `nofile` limits to `1048576`, tune `somaxconn`, `tcp_tw_reuse`, and shard across a fleet of stateless WS edge nodes (~10k–20k sockets per node).

2. **Redis Pub/Sub Broadcast Fan-Out**
   - With `M` gateways subscribed to `krikbuzz:match:*`, Redis performs `O(M)` writes per ball. A single Redis process saturates CPU/network if thousands of gateways subscribe or high-frequency chat bursts hit the same channel.
   - Mitigation: Introduce a 2-tier pub/sub topology (regional fan-out hubs or Redis Cluster sharded channels / NATS JetStream) and batch high-frequency chat messages.

3. **Reconnect Storm on PostgreSQL**
   - If a gateway restarts and 20,000 fans reconnect simultaneously with `since=N`, 20,000 concurrent `SELECT * FROM "Ball"` queries will saturate PostgreSQL connection pools and CPU.
   - Mitigation:
     - Frontend exponential backoff **with jitter** (already implemented in `useMatchSocket.ts`).
     - Cache recent ball replay windows (`seq` range snapshots) in Redis/CDN edge.
     - Single-flight coalescing on the gateway when multiple clients request the same `matchId` replay window.

4. **Node.js Event Loop & Per-Socket Serialization**
   - Running `JSON.stringify(event)` 100,000 times per ball blocks the event loop and spikes GC pauses.
   - Mitigation: Pre-serialize each Redis event **once per gateway** (already implemented in `wsServer.ts`), and offload TLS termination to edge load balancers (Envoy / ALB / Cloudflare).

5. **Slow Consumers / Memory Pressure**
   - Mobile clients on flaky 3G networks accumulate outbound TCP send buffers.
   - Mitigation: Enforce `bufferedAmount` limits (`1 MiB` already implemented in `wsServer.ts`), disconnect slow sockets cleanly, and let them catch up via `since` cursor replay.
