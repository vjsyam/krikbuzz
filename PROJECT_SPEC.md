# Krikbuzz Live — Project Specification

## 1. Overview

**Krikbuzz Live** is a production-quality, real-time cricket match centre powered by AI, built as a distributed full-stack TypeScript monorepo (`pnpm` workspaces).

## 2. Primary Objectives

Implement every mandatory requirement (`M1`–`M7`), both good-to-have requirements (`G1`–`G2`), and all three bonus features with zero placeholder functionality, zero mocked production endpoints, zero fake statistics, and zero simulated AI responses presented as real AI.

## 3. Technology Stack

- **Monorepo**: `pnpm` workspaces
- **Shared Package** (`packages/shared`): Zod validation schemas, shared TypeScript types, cricket scoring math helpers, prediction bucket logic, constants
- **Frontend** (`apps/web`): Next.js (App Router, TypeScript), Tailwind CSS, Radix UI primitives, Lucide React icons, Zustand, TanStack Query, Recharts, Web Push / Service Worker PWA, Web Speech API
- **Backend** (`apps/api`): Node.js, Express, TypeScript, native WebSockets (`ws`), PostgreSQL + Prisma ORM, Redis Pub/Sub + Lua/sorted-set rate limiting, BullMQ async jobs, JWT + Argon2id, Zod, Pino structured logging, provider-independent AI adapter (Gemini / Groq)
- **Testing & QA**: Vitest, Supertest, Playwright, k6 load testing script
- **DevOps**: Docker, Docker Compose (Postgres, Redis, 2 API instances, nginx WS/HTTP load balancer, worker, web), GitHub Actions CI

## 4. Exact API Contract

All routes preserve exact paths and response shapes. Extra fields are additive only.

### Health Check
- `GET /api/health`
- Response `200`: `{"status":"ok"}` (may include additive metadata like `instanceId`, `db`, `redis`, `timestamp`)

### Authentication
- `POST /api/auth/signup`
  - Body: `{"email":"...","password":"...","name":"..."}`
  - Response `201`: `{"token":"...","user":{...}}` (never exposes `passwordHash`)
- `POST /api/auth/login`
  - Body: `{"email":"...","password":"..."}`
  - Response `200`: `{"token":"...","user":{...}}`

### Matches & Deliveries (Public Read)
- `GET /api/matches` — List matches with live scoreboard summary
- `GET /api/matches/:id/balls?since=0` — Response: `{"balls":[...]}` ordered by strictly increasing `seq > since`

### Real-Time WebSocket (Public Subscribe)
- Endpoint: `/ws?matchId=demo&since=0`
- Every ball message is valid JSON containing `{"type":"ball","seq":1,...}`
- Replays every missed ball (`seq > since`) in ascending order before delivering any new live balls.
- Supports `leaderboard`, `chat`, `commentary`, `summary`, `prediction_lock`, `error`, and `pong` events.

### Predictions (Bearer Auth Required)
- `POST /api/matches/:id/predictions`
  - Body: `{"innings":1,"over":2,"bucket":"6-10"}`
  - Allowed buckets: `"0-5"`, `"6-10"`, `"11+"`
- `GET /api/matches/:id/leaderboard`

### Match Chat (Bearer Auth Required to Post)
- `POST /api/matches/:id/chat`
  - Body: `{"text":"..."}`
  - Enforces 5 messages per rolling 10-second window (Redis-backed, not in-memory).
  - AI moderation blocks abusive messages with HTTP `422`.

### Match Q&A (Bearer Auth Required)
- `POST /api/matches/:id/ask`
  - Body: `{"question":"..."}`
  - Response: `{"answer":"..."}` (plus additive `citations`/`grounded`/`refused` fields)

### Simulator Control (Admin Bearer Auth Required)
- `POST /api/matches/:id/simulate`
  - Starts/steps/stops match delivery simulation independently of connected clients.
  - Resuming/restarting never resets `match.nextSeq` or existing deliveries.

## 5. Non-Negotiable Requirements

| ID | Requirement |
| --- | --- |
| M1 | Secure authentication (JWT + Argon2id) and server-enforced `fan` / `admin` roles. |
| M2 | Persist every delivery with strictly increasing integer `seq` (`Match.nextSeq` inside DB transaction). Calculate runs, wickets, legal-ball overs (`X.Y`), and run rate accurately (wides/no-balls do not increment legal ball count). |
| M3 | Fan out each ball to every subscribed client within 1s under 50-client test. Replay all missed balls in order before sending new live balls after reconnect. |
| M4 | One prediction per fan per over (`UNIQUE(matchId, userId, innings, over)`). Lock predictions atomically when the over starts. Award 10 pts (exact bucket), 3 pts (adjacent bucket), 0 otherwise. Real-time leaderboard updates via transactional outbox + Redis Pub/Sub. |
| M5 | Real-time match chat. Rolling 10s window of max 5 messages per user via Redis sorted set. AI moderation blocks abusive messages with HTTP `422`. |
| M6 | Generate one line of AI commentary per delivery using only supplied ball facts, asynchronously via BullMQ (never blocking ball delivery). Match Q&A uses verified DB facts and refuses unsupported questions. |
| M7 | Responsive mobile-first product with loading, empty, error, reconnecting, and offline states. Keyboard accessibility and screen-reader support (ARIA live regions, focus rings, semantic HTML). |
| G1 | WebSocket scaling across two API instances (`api-1`, `api-2`) through Redis Pub/Sub. |
| G2 | AI innings summary containing **exactly three** grounded highlights. |
| B1 | Wicket push notifications (Web Push VAPID subscription + BullMQ dispatch on wicket events). |
| B2 | Offline-capable scorecard PWA (`manifest.webmanifest`, service worker caching shell & last scorecard snapshot, offline banner). |
| B3 | Voice-based Ask the Match (Web Speech API `SpeechRecognition` input + optional `speechSynthesis` readout with graceful unsupported-browser fallback). |

## 6. Out of Scope / Strict Prohibitions

- No fake users, fake online counts, or fake leaderboard entries in production.
- No in-memory rate limiter as the production solution.
- No process-local counters for globally significant sequence numbers.
- No AI calls inside the critical ball-generation database transaction.
- No secrets, passwords, hashes, or provider keys in API responses or logs.
- No fabricated benchmark or test results.
