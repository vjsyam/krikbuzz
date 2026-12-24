# Krikbuzz Live

A real-time cricket match centre with strictly ordered WebSocket streaming, PostgreSQL transactional consistency, Redis Pub/Sub fan-out, over predictions with live leaderboard, moderated fan chat, and grounded AI analysis.

## Live Deployment

| Service | URL |
| --- | --- |
| Web Application (Vercel) | https://krikbuzz-topaz.vercel.app |
| Demo Match Centre | https://krikbuzz-topaz.vercel.app/matches/demo |
| REST API (Render) | https://krikbuzz-rt24.onrender.com |
| Health Check (`{"status":"ok"}`) | https://krikbuzz-rt24.onrender.com/api/health |
| Readiness Check (DB + Redis) | https://krikbuzz-rt24.onrender.com/api/ready |
| Native WebSocket Stream | `wss://krikbuzz-rt24.onrender.com/ws?matchId=demo&since=0` |

> The `"demo"` match uses the verified India vs Australia 1st T20I playing XIs (Oct 29, 2025, Manuka Oval, Canberra) and is explicitly labeled as **`SIMULATED · T20`**, never real-world live cricket scores.

## Feature Overview

- **Public Live Match Centre** — Scoreboard, legal-ball overs (`17` legal balls = `2.5`), run rate, ball-by-ball commentary feed with honest `AI commentary` / `Factual summary` labeling, batting & bowling scorecard tables, and Recharts scoring analytics.
- **Strictly Ordered Real-Time Delivery** — Native `ws` WebSocket gateway with watermarked replay-before-live transition, sequence deduplication, slow-consumer backpressure (`1 MiB`), and jittered exponential reconnect with REST gap repair.
- **Authentication & RBAC** — Argon2id password hashing, HS256 JWT with explicit `issuer`/`audience`/`expiresIn`, `HttpOnly` cross-origin session cookies (`SameSite=None; Secure` in production) with CSRF origin checks, Bearer-token REST support, and server-enforced `ADMIN` role on `POST /api/matches/:id/simulate` (including `start`, `stop`, `step`, and monotonic `new_cycle`).
- **Over Predictions & Live Leaderboard** — One prediction per fan per over, atomic `SELECT ... FOR UPDATE` lock on the first delivery attempt (including wides/no-balls), exact `10` / adjacent `3` / miss `0` scoring, partial-over voiding, deterministic tie-breaking, and zero email exposure.
- **Moderated Fan Chat** — Redis sorted-set Lua rolling 10s / 5-attempt rate limit (`429`), Unicode `NFKC` normalization, HTML/XSS rejection (`400`), layered abuse & prompt-injection moderation (`422`), and fail-closed outage handling (`503`).
- **Grounded AI Pipeline** — Multi-model round-robin pool with automatic failover across **Gemini** (`gemini-3.1-flash-lite`, `gemini-3.6-flash`, `gemini-3.7-flash`) and **Groq** (`qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`), per-model circuit breakers, 15-minute `daily_quota` cooldown, viewer-aware commentary gating (`0` viewers = `0` AI calls burned), 90s stale-job guard, allowlisted deterministic Ask the Match intent engine, and 3-highlight innings summaries.
- **Bonus Features** — Offline-capable PWA with IndexedDB snapshot + matched cursor cache (`sw.js` v5), real VAPID Web Push wicket notifications with per-`(subscriptionId, matchId, seq)` deduplication and admin `/api/push/test` diagnostic endpoint, and Voice Ask the Match with editable transcript confirmation.

## Technology Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Radix UI, Lucide icons, Zustand, TanStack Query, Recharts
- **Backend:** Node.js, Express 4, native `ws`, Pino structured logging, Zod validation
- **Data & Async:** PostgreSQL 16, Prisma 5, Redis 7 (Pub/Sub + Lua rate limit), BullMQ
- **Security:** Argon2id, JWT (`HS256`), Helmet, CORS allowlist, CSRF Origin check
- **Testing & CI:** Vitest, Supertest, Playwright, k6 + native Node WS load verifier, GitHub Actions

## System Architecture

```mermaid
flowchart LR
    Web["Next.js App (apps/web)"] -->|HTTPS /api/*| Proxy["Load Balancer / Nginx"]
    Web -->|WSS /ws?matchId=demo&since=N| Proxy
    Proxy --> API1["API Gateway A (apps/api)"]
    Proxy --> API2["API Gateway B (apps/api)"]
    Sim["Simulator (apps/simulator)"] -->|TX + OutboxEvent| PG[("PostgreSQL 16")]
    API1 --> PG
    API2 --> PG
    API1 <-->|Pub/Sub + Lua Rate Limit| Redis[("Redis 7")]
    API2 <-->|Pub/Sub + Lua Rate Limit| Redis
    Worker["Worker (apps/worker / embedded)"] -->|FOR UPDATE SKIP LOCKED| PG
    Worker -->|Publish| Redis
    Worker -->|BullMQ| AI["6-Model AI Pool (Gemini + Groq)"]
```

Detailed diagrams and ADRs: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/ADR.md](./docs/ADR.md).

## Monorepo Layout

- `apps/web` — Next.js App Router frontend (9 routes, light/dark themes, mobile bottom nav)
- `apps/api` — Express REST API, native WebSocket gateway, demo simulator loop, and optional embedded BullMQ worker
- `apps/simulator` — Standalone continuous match simulator (for multi-service Docker Compose)
- `apps/worker` — Standalone outbox relay & BullMQ worker
- `packages/database` — Normalized v2 Prisma schema, SQL migration with `CHECK` constraints, seed, admin CLI
- `packages/cricket-engine` — Pure deterministic T20 cricket rules, free hits, chase math, bowling rotation, seeded PRNG
- `packages/shared` — Shared Zod schemas, DTO types, prediction helpers
- `packages/config` — Shared strict TypeScript configs

## Local Setup

```bash
cp .env.example .env
pnpm install
pnpm --filter @krikbuzz/api db:generate
pnpm run build
pnpm run typecheck
pnpm run test
```

### Docker Compose (2-Instance WebSocket Scaling — G1)

```bash
docker compose up --build -d
pnpm db:migrate && pnpm db:seed
```

Services: `postgres:16-alpine`, `redis:7-alpine` (AOF enabled), `api-a`, `api-b`, `simulator`, `worker`, `nginx` (`:8080`), `web` (`:3000`).

## API Contract Examples

```bash
# Exact health contract -> {"status":"ok"}
curl https://krikbuzz-rt24.onrender.com/api/health

# Signup (always creates FAN)
curl -X POST https://krikbuzz-rt24.onrender.com/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"fan@example.com","password":"StrongPassword123!","name":"Fan One"}'

# Ball replay
curl "https://krikbuzz-rt24.onrender.com/api/matches/demo/balls?since=0"

# Submit prediction (Bearer token required)
curl -X POST https://krikbuzz-rt24.onrender.com/api/matches/demo/predictions \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"innings":1,"over":2,"bucket":"6-10"}'
```

Full OpenAPI spec: [docs/openapi.yaml](./docs/openapi.yaml). More examples: [docs/AUTH_CURL_EXAMPLES.md](./docs/AUTH_CURL_EXAMPLES.md).

### Native WebSocket Example

```js
import WebSocket from "ws";

const ws = new WebSocket("wss://krikbuzz-rt24.onrender.com/ws?matchId=demo&since=0");
ws.on("message", (raw) => {
  const event = JSON.parse(raw.toString());
  if (event.type === "ball") {
    console.log(`#${event.seq} ${event.overs} ov — ${event.totalRuns}/${event.totalWickets}`);
  }
});
```

## Prediction Scoring Rules

1-based `innings` and `over`. Total team runs in the over **including extras**:
- `0-5`, `6-10`, `11+`
- Exact bucket: **10 points**
- Adjacent bucket: **3 points**
- Miss: **0 points**
- Partial overs (innings ends before 6 legal balls) are voided.

Details: [docs/PREDICTIONS.md](./docs/PREDICTIONS.md).

## AI Grounding Approach

- Ball delivery **never waits** for an LLM. Commentary is enqueued asynchronously via BullMQ only when active WebSocket viewers are connected (`getMatchClientCount(matchId) > 0`).
- `verifiedLine()` validates every number, player name, and outcome flag (`six`, `four`, `dot`, `wide`, `no-ball`, `wicket`) before persisting AI commentary. Fallback lines are honestly labeled **`Factual summary`**.
- `POST /api/matches/:id/ask` resolves allowlisted intents directly against verified PostgreSQL facts using deterministic templates. Unsupported questions and prompt injections are refused with `"I don't have enough information in this match's stored data to answer that."`

## Verified Test & Live Smoke Results

### Automated Tests (All Passing)
- `@krikbuzz/cricket-engine`: **10 / 10 passed**
- `@krikbuzz/shared`: **7 / 7 passed**
- `@krikbuzz/api` (`api`, `ai`, `chat`, `push`, `recovery`): **34 / 34 passed**
- **Total:** **51 / 51 passed**
- Production builds verified: `shared`, `api`, and `web` (**9 / 9 routes**, 0 type errors).

### Live 50-Client Native WebSocket Tests (`wss://krikbuzz-rt24.onrender.com/ws`)
- **Live Streaming + 10-Client Disconnect/Reconnect Test (Dec 24, `cycle 54`, `seq 12257–12262`):**
  - `50 / 50` clients connected & stayed in sync (`268` live ball events received while ticking)
  - All `10 / 10` disconnected clients replayed all `3` missed balls in exact order before live events (`avgRecoveryMs: 1736ms`)
  - **Missing:** `0` | **Duplicates:** `0` | **Out-of-order:** `0` | **Errors:** `0` | **`pass: true`**
- **Ordered Replay Burst Test (`seq 5801–5820`, 20 balls × 50 clients):**
  - `1,000 / 1,000` delivered | **Missing:** `0` | **Duplicates:** `0` | **Out-of-order:** `0` | **Errors:** `0`
  - **Replay completion (India → Render):** `min 1463ms` · `p50 2710ms` · `p95 3204ms` · `max 3337ms`

### Live Production Smoke Test (`https://krikbuzz-rt24.onrender.com`)
- `GET /api/health` → `200 {"status":"ok"}`
- `POST /api/auth/signup` (with `role: "ADMIN"`) → `201`, server enforced `role: "FAN"`, no `passwordHash`
- `POST /api/matches/demo/simulate` → `401` (guest), `403` (fan)
- `POST /api/matches/demo/predictions` → `201` (first), `409` (duplicate)
- `POST /api/matches/demo/chat` → `400` (XSS `<script>`), `201` (clean message), `422 MODERATION_BLOCKED` (abuse)
- `POST /api/matches/demo/ask` → `200` (`"Sanju Samson is the top scorer with 39 runs off 20 balls (SR 195.0)."`), `200` (`refused: true` on weather question)
- `GET /api/push/public-key` → `200 {"configured":true}`; `POST /api/push/test` → **`HTTP 201` delivered via FCM**
- `GET /api/matches/demo/summary` → Live 3-highlight innings summaries verified (`gemini-3.5-flash-lite`)

## Key Engineering Trade-Offs & Limitations

- **Reconnect replay safety:** Clients register in `replaying` state with a bounded live buffer *before* querying PostgreSQL at a durable high-watermark, drain buffered events strictly ordered with dedupe (`seq <= lastSentSeq`), and switch atomically to live mode.
- **Scaling bottleneck at 100,000 fans:** Single-node WebSocket fan-out/TLS/egress and reconnect storms against PostgreSQL. Scaling path: horizontal gateway nodes behind match-sharded routing, shared pre-serialized payloads, cached recent replay windows, read replicas, and connection admission control ([docs/SCALING.md](./docs/SCALING.md)).
- **Render free tier:** Runs 1 API instance (`api-a`) with an embedded worker and sleeps after inactivity; Docker Compose runs the full 2-instance Redis Pub/Sub topology (`api-a`, `api-b`).
- **Free-tier AI quotas:** Controlled via viewer-aware commentary gating, 6-model round-robin pooling, independent circuit breakers, and 15-minute `daily_quota` cooldowns.

## Further Reading

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Mermaid diagrams & consistency guarantees
- [docs/ADR.md](./docs/ADR.md) — Architecture decision records
- [docs/SCALING.md](./docs/SCALING.md) — 50 to 100,000 fan scaling analysis
- [docs/WALKTHROUGH.md](./docs/WALKTHROUGH.md) — Interview pitch & 5-minute demo script
- [docs/EVALUATION.md](./docs/EVALUATION.md) — `M1`–`M7`, `G1`–`G2`, and bonus matrix
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Production deployment guide
- [docs/OPERATIONAL_RUNBOOK.md](./docs/OPERATIONAL_RUNBOOK.md) — Incident playbooks
