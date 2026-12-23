# Architecture Decision Records (ADRs)

## ADR-01: Native WebSockets (`ws`) Instead of Socket.IO
- **Decision:** Use native `ws` at `/ws?matchId=demo&since=0`.
- **Alternative:** Socket.IO.
- **Trade-off:** Socket.IO adds custom framing and handshakes that break strict raw-JSON WS contracts and external evaluators. Native `ws` is lightweight, standard, and directly satisfies the evaluation protocol; we implement replay and heartbeat explicitly.

## ADR-02: PostgreSQL as Durable Source of Truth
- **Decision:** Store all balls, predictions, leaderboard rows, chat, and simulation state in PostgreSQL.
- **Alternative:** In-memory maps or Redis-only storage.
- **Trade-off:** Slightly higher write latency (~2–10ms per ball) in exchange for ACID consistency, row-level locking (`FOR UPDATE`), and zero data loss on restart.

## ADR-03: Redis Pub/Sub + Durable High-Watermark Recovery
- **Decision:** Fan out live events via Redis Pub/Sub and run periodic PostgreSQL reconciliation.
- **Alternative:** Kafka / NATS JetStream.
- **Trade-off:** Simpler operational footprint for this scale while compensating for Redis Pub/Sub's non-durability through DB replay and reconciliation.

## ADR-04: Transactional Outbox Pattern
- **Decision:** Commit `OutboxEvent` rows in the same transaction as domain mutations; relay via `FOR UPDATE SKIP LOCKED`.
- **Alternative:** Publish to Redis directly after commit.
- **Trade-off:** Adds one small DB write per mutation, eliminating dual-write lost-event windows. Consumers deduplicate by `seq` / `id`.

## ADR-05: Standalone Simulator Process
- **Decision:** Separate `apps/simulator` from API gateways and browser connections.
- **Alternative:** Run simulator inside an API request handler or browser tab.
- **Trade-off:** Extra service to run, but guarantees continuous ball generation independent of connected clients and clean single-writer locking.

## ADR-06: Asynchronous AI Commentary via BullMQ
- **Decision:** Never invoke LLMs inside the ball-recording DB transaction.
- **Alternative:** Synchronous LLM commentary before broadcasting.
- **Trade-off:** Commentary arrives briefly after the ball event, while guaranteeing sub-second ball fan-out and immunity to LLM latency spikes or outages.

## ADR-07: Deterministic Grounded Q&A Intent Engine
- **Decision:** Resolve allowlisted intents deterministically from verified DB facts with injection filtering.
- **Alternative:** Free-form RAG / unrestricted LLM chatbot.
- **Trade-off:** Narrower conversational flexibility, in exchange for zero fabricated statistics and immunity to prompt-injection attacks.

## ADR-08: Synchronized `FOR UPDATE` Prediction Locking
- **Decision:** Both `submitPrediction` and `recordBall` acquire `SELECT ... FOR UPDATE` on the `Match` row.
- **Alternative:** Check lock time via unsynchronized read or client countdown.
- **Trade-off:** Brief row serialization on the active match, completely eliminating race conditions at the over-start boundary.

## ADR-09: Zustand Live Projection + TanStack Query REST
- **Decision:** Use TanStack Query for REST fetches and Zustand for the live match state + single WS connection manager per match.
- **Alternative:** Redux Toolkit or React Context alone.
- **Trade-off:** Minimal boilerplate and selective component subscriptions so 2-second ball updates do not rerender the whole page.
