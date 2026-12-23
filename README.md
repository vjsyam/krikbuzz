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

> The `"demo"` match is explicitly labeled as a **simulated demo**, never real-world live cricket scores.

## Feature Overview

- **Public Live Match Centre** — Scoreboard, overs (`17` legal balls = `2.5`), run rate, ball-by-ball feed, batting & bowling scorecard tables, Recharts scoring analytics.
- **Strictly Ordered Real-Time Delivery** — Native `ws` WebSocket gateway with watermarked replay-before-live transition, sequence deduplication, slow-consumer backpressure (`1 MiB`), and jittered exponential reconnect with REST gap repair.
- **Authentication & RBAC** — Argon2id password hashing, HS256 JWT with explicit `issuer`/`audience`/`expiresIn`, `HttpOnly` `SameSite=Lax` cookies with CSRF origin checks, Bearer-token REST support, and server-enforced `ADMIN` role on simulation.
- **Over Predictions & Live Leaderboard** — One prediction per fan per over, atomic `SELECT ... FOR UPDATE` lock on the first delivery attempt (including wides/no-balls), exact `10` / adjacent `3` / miss `0` scoring, deterministic tie-breaking, zero email exposure.
- **Moderated Fan Chat** — Redis sorted-set Lua rolling 10s / 5-attempt rate limit, Unicode `NFKC` normalization, HTML/XSS rejection (`400`), layered abuse & prompt-injection moderation (`422`), fail-closed outage handling (`503`).
- **Grounded AI Pipeline** — Provider-independent adapter (Gemini / Groq), async non-blocking BullMQ ball commentary, allowlisted deterministic Ask the Match intent engine with refusal of unsupported/injected prompts, and 3-highlight innings summaries.
- **Bonus Features** — Offline-capable PWA with IndexedDB snapshot + matched cursor cache, Web Push wicket alerts with tag deduplication, and Voice Ask the Match with editable transcript confirmation.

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
    Worker["Worker (apps/worker)"] -->|FOR UPDATE SKIP LOCKED| PG
    Worker -->|Publish| Redis
    Worker -->|BullMQ| AI["Gemini / Groq Adapter"]
```

Detailed diagrams and ADRs: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/ADR.md](./docs/ADR.md).

## Monorepo Layout

- `apps/web` — Next.js App Router frontend (light/dark themes, 7 routes)
- `apps/api` — Express REST API & native WebSocket gateway
- `apps/simulator` — Standalone continuous match simulator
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

### Docker Compose (Full Multi-Instance Stack)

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

- Ball delivery **never waits** for an LLM. Commentary is enqueued asynchronously via BullMQ.
- `POST /api/matches/:id/ask` resolves allowlisted intents directly against verified PostgreSQL facts using deterministic templates. Prompt injection, secret probing, betting guarantees, and external trivia are refused with `"I don't have enough information in this match's stored data to answer that."`
- When AI keys are absent, the server reports unconfigured status honestly instead of fabricating commentary.

## Automated Test Results

Actual results recorded in [docs/TEST_REPORT.md](./docs/TEST_REPORT.md):

- `@krikbuzz/cricket-engine`: **10 / 10 passed**
- `@krikbuzz/shared`: **7 / 7 passed**
- `@krikbuzz/api` (`api`, `ai`, `chat`): **25 / 25 passed**
- **Total:** **42 / 42 passed**
- Production builds verified for `cricket-engine`, `database`, `simulator`, `worker`, and `web` (7 routes).

## Known Limitations & Trade-Offs

- `packages/database` defines the normalized v2 Prisma schema (`MatchCycle`, `Innings`, `BallCommentary`, `OverResult`), while `apps/api` currently runs against `apps/api/prisma/schema.prisma` (v1) in Render. Consolidating `apps/api` onto `@krikbuzz/database` is the next cleanup task.
- Render's free web tier sleeps after inactivity; always-on paid instances are required for uninterrupted 24/7 simulation.
- Live 50-client latency measurements, Playwright E2E, axe, and Lighthouse runs are documented as manual/post-deploy commands in [docs/TEST_REPORT.md](./docs/TEST_REPORT.md) — no unmeasured metrics are claimed.

## Further Reading

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Mermaid diagrams & consistency guarantees
- [docs/ADR.md](./docs/ADR.md) — Architecture decision records
- [docs/SCALING.md](./docs/SCALING.md) — 50 to 100,000 fan scaling analysis
- [docs/WALKTHROUGH.md](./docs/WALKTHROUGH.md) — Interview pitch & 5-minute demo script
- [docs/EVALUATION.md](./docs/EVALUATION.md) — `M1`–`M7`, `G1`–`G2`, and bonus matrix
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Production deployment guide
- [docs/OPERATIONAL_RUNBOOK.md](./docs/OPERATIONAL_RUNBOOK.md) — Incident playbooks
