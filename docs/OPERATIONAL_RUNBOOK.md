# Krikbuzz Live — Operational Runbook

## Key Signals to Monitor
- `GET /api/health` — liveness (`{"status":"ok"}`)
- `GET /api/ready` — dependency readiness (`database`, `redis`)
- Structured Pino logs (`requestId`, `instanceId`, `matchId`, `seq`, `errorCategory`)
- Process memory, active WS connections per instance, outbox backlog (`SELECT count(*) FROM "OutboxEvent" WHERE "publishedAt" IS NULL`), AI queue depth, simulator last-delivery age.

## Incident Playbooks

### 1. Outbox Backlog Growing
- Check `worker` container status and Redis connectivity (`REDIS_URL`).
- Verify unpublished count:
  ```sql
  SELECT count(*), min("createdAt") FROM "OutboxEvent" WHERE "publishedAt" IS NULL;
  ```
- Restart `worker`; `FOR UPDATE SKIP LOCKED` safely resumes without dropping events.

### 2. AI Provider Outage / Circuit Breaker Open
- Ball delivery continues unaffected (AI is strictly async via BullMQ).
- Check `GEMINI_API_KEY` / `GROQ_API_KEY` quota and billing status.
- Chat moderation **fails closed** (`503 MODERATION_UNAVAILABLE`) during an AI moderation outage; scoreboard and WS remain live.

### 3. Simulator Stalled
- Check `simulator` logs for DB lock/connection errors.
- Verify `SimulationState.running` for `"demo"`.
- Restarting `simulator` resumes from durable `Match.lastSeq` — sequence numbers **never reset**.

### 4. Redis Restart / Brief Disconnect
- API gateways automatically resubscribe to `krikbuzz:match:*` and run durable high-watermark reconciliation against PostgreSQL on reconnect.
