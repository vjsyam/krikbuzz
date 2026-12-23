# Krikbuzz Live — Implementation Plan

## Phase 1: Planning & Specifications
- [x] Inspect workspace and installed toolchain
- [x] Create `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `TRACEABILITY_MATRIX.md`, `AGENTS.md`

## Phase 2: Monorepo Scaffold & Shared Package
- [x] Initialize git repository and root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `.env.example`
- [x] Create `packages/shared` with Zod schemas, API contract types, cricket scoring rules (`computeNextBallStats`, `formatOvers`, `calculateRunRate`), and prediction bucket helpers (`scorePrediction`, `PREDICTION_BUCKETS`)
- [x] Add unit tests for shared scoring & prediction logic (`7/7` passing)

## Phase 3: Database Schema & API Core (`apps/api`)
- [x] Configure Prisma schema (PostgreSQL) with all models, constraints, indexes, and transactional outbox
- [x] Add seed script for demo match (`id: "demo"`) and admin bootstrap (via env vars, never hardcoded prod secrets)
- [x] Implement env validation (Zod), Pino structured logging, Argon2id hashing, JWT auth & RBAC middleware
- [x] Implement `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/matches`, `GET /api/matches/:id/balls?since=0`
- [x] Write Vitest + Supertest tests (`7/7` passing)

## Phase 4: Real-Time WebSocket, Transactional Outbox & Simulator
- [x] Implement Redis Pub/Sub manager & atomic Lua rolling-window rate limiter
- [x] Implement transactional `recordBall()` service with `Match` row lock, prediction lock on over start, and prediction settlement on over end
- [x] Implement transactional outbox relay (`FOR UPDATE SKIP LOCKED` → Redis Pub/Sub → `publishedAt`)
- [x] Implement native `ws` server at `/ws?matchId=...&since=...` with replay-before-live buffering & deduplication
- [x] Implement independent match simulator (`POST /api/matches/:id/simulate`, admin-only) backed by PostgreSQL `SimulationState`
- [ ] Live DB/Redis integration & 50-client k6 load run (blocked locally: requires PostgreSQL + Redis >= 5.0 via Docker Compose)

## Phase 5: Predictions, Chat, Moderation & AI Pipeline
- [x] Implement `POST /api/matches/:id/predictions` and `GET /api/matches/:id/leaderboard`
- [x] Implement `POST /api/matches/:id/chat` with Redis rolling 10s/5-msg rate limit and AI moderation (`422` on abusive messages)
- [x] Implement provider-independent AI adapter (Gemini & Groq) with strict grounded prompts and explicit unconfigured state
- [x] Implement BullMQ queues & workers for async ball commentary (`M6`), innings summary (`G2`, exactly 3 highlights), and wicket push notifications (`B1`)
- [x] Implement `POST /api/matches/:id/ask` grounded in verified PostgreSQL match facts
- [ ] Live Gemini/Groq API verification (requires `GEMINI_API_KEY` or `GROQ_API_KEY`)

## Phase 6: Next.js Live Match Centre Frontend (`apps/web`)
- [x] Design & configure Tailwind theme, dark sports broadcast aesthetic, Radix UI primitives, Lucide icons
- [x] Implement Zustand store + TanStack Query provider + resilient WebSocket client with auto-reconnect and `since` cursor replay
- [x] Build Live Match Centre dashboard (score header, ball timeline, Recharts analytics, over predictor + leaderboard, moderated chat, voice Ask the Match, AI innings summary, admin simulator controls, auth dialog)
- [x] Include loading, empty, error, reconnecting, and offline states + ARIA live regions & keyboard focus states (`M7`)

## Phase 7: Bonus Features & DevOps
- [x] Web Push VAPID notifications (`B1`): subscribe/public-key API + browser push manager + service worker handler
- [x] Offline-capable scorecard PWA (`B2`): `manifest.webmanifest`, service worker, localStorage snapshot fallback, offline banner
- [x] Voice-based Ask the Match (`B3`): Web Speech API mic toggle + speech readout with graceful fallback
- [x] Dockerfiles (`apps/api`, `apps/web`), `docker-compose.yml` (Postgres, Redis 7, `api-1`, `api-2`, Nginx LB, worker, web), `infra/nginx.conf`
- [x] k6 load test script (`tests/load/ws-50-clients.js`)
- [x] Playwright E2E spec (`apps/web/tests/e2e/match-centre.spec.ts`)
- [x] GitHub Actions CI workflow (`.github/workflows/ci.yml`)

## Phase 8: Verification & Handoff
- [x] Run typecheck (`pnpm run typecheck` — passed, 0 errors)
- [x] Run unit/API tests (`pnpm run test` — 14/14 passed)
- [x] Run production builds (`pnpm run build` — shared, api, web all passed)
- [x] Commit cleanly to git

## Architectural Risks & Blocked Live Verifications
- Local Windows Redis detected at port 6379 is `3.0.504`, whereas BullMQ requires Redis `>= 5.0.0`. Use `docker compose up --build` (uses `redis:7-alpine`) for live queue/worker execution.
- `DATABASE_URL`, `GEMINI_API_KEY` / `GROQ_API_KEY`, and `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` are not configured in this environment, so live database E2E, live AI provider responses, and live Web Push delivery remain to be verified once those credentials/services are started.
