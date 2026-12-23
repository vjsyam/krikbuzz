# Krikbuzz Live — Scaling Analysis

> All projections beyond the implemented 2-gateway topology are **engineering estimates**, not measured benchmark claims.

| Scale | Topology | First Likely Bottleneck | Required Mitigations |
| --- | --- | --- | --- |
| **50 clients** | 1–2 API gateways, 1 Postgres, 1 Redis | None under normal load (target `< 1s` p99/max) | Current architecture (`ws` + single JSON serialization per gateway) |
| **1,000 clients** | 2 API gateways behind Nginx/ALB | Reconnect burst DB reads if a gateway restarts | Jittered reconnect backoff (implemented), pooled DB connections |
| **10,000 clients** | 4–6 stateless WS gateways | Redis Pub/Sub outbound writes, OS `nofile` limits | Raise `ulimit -n`, cache recent ball replay windows in Redis |
| **100,000 clients** | Regional WS edge fleet (~10–20 nodes) | Single-node Redis CPU/network, Postgres replay storm, TLS termination CPU | 2-tier pub/sub or Redis Cluster / NATS, CDN-cached replay snapshots, read replicas, snapshot-based init, admission control |

## Resource Dimensions
- **Gateway memory:** ~5–15 KiB per idle TLS WebSocket socket; 100k sockets require ~1–2 GiB just for socket state before buffers.
- **Serialization CPU:** Pre-serializing each Redis event **once per gateway** (implemented in [wsServer.ts](../apps/api/src/ws/wsServer.ts)) avoids `O(N)` `JSON.stringify` per ball.
- **Slow consumers:** Capped at `bufferedAmount > 1 MiB` (`1013` disconnect + cursor replay).
- **AI provider quotas:** Decoupled via BullMQ queues, circuit breaker, and exponential backoff; ball delivery latency is unaffected by AI throttling.
- **Hot match partitions:** Popular matches concentrate writes on one `Match` row; keep transactions short (<10ms) with zero network I/O inside `FOR UPDATE`.
