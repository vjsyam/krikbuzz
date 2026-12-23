# Krikbuzz Live — QA & Performance Test Report

## 1. Test Environment
- **OS:** Windows (PowerShell 5.1)
- **Node.js:** `v18.20.0`
- **pnpm:** `9.15.4`
- **Docker:** `29.9.3` (daemon not started inside sandbox)
- **Local Redis on port 6379:** `3.0.504` (BullMQ requires Redis `>= 5.0.0`; `docker-compose.yml` pins `redis:7-alpine`)
- **PostgreSQL:** Not running locally during automated test run
- **AI Credentials:** Not loaded in automated test environment

## 2. Actual Automated Test Results (`42 / 42` Passed)

| Suite | Command | Files | Passed | Failed | Duration |
| --- | --- | :---: | :---: | :---: | :---: |
| Cricket Engine | `pnpm --filter @krikbuzz/cricket-engine test` | 1 | **10** | 0 | 816ms |
| Shared Package | `pnpm --filter @krikbuzz/shared test` | 2 | **7** | 0 | 776ms |
| API Contract, AI & Chat | `pnpm --filter @krikbuzz/api exec vitest run` | 3 | **25** | 0 | 2.18s |
| **Total** | | **6** | **42** | **0** | |

### Coverage Highlights
- **Cricket Engine (`10/10`)**: Overs quotient/remainder (`17 -> "2.5"`), zero-ball run rate, chase metrics without `Infinity`/`NaN`, wides/no-balls/free hits, dismissal rules on no-balls/free hits, strike rotation (odd runs + 6th ball), bowling rotation & 4-over limit, all-out innings, successful chase, tied match, prediction scoring, factual descriptions, 200-step seeded property test.
- **Shared Package (`7/7`)**: Scoring math, legal-ball filtering, complete 3×3 prediction scoring matrix & boundary buckets (`0, 5, 6, 10, 11, 36`).
- **API Contract & Security (`15/15`)**: Argon2id hash/verify, JWT `HS256`/issuer/audience/expiry/tamper rejection, `passwordHash` exclusion, mass-assignment stripping (`role`/`isAdmin`), `HttpOnly`/`SameSite=Lax` cookie header, exact `GET /api/health` (`{"status":"ok"}`), bounded `GET /api/ready` (`503` promptly when DB/Redis down), `401` on protected endpoints, `403` on non-admin simulate, `403` CSRF rejection on bad origin cookie mutation, logout cookie clearing, `400` validation errors.
- **Grounded AI Intent Engine (`5/5`)**: Deterministic verified answers (`score`, `top_scorer`, `most_wickets`, `runs_in_over`, `boundaries`, `last_wicket`, `player_batting_stats`), prompt-injection & secret-probing refusal, external trivia/betting refusal, zero-ball safety, circuit breaker (`CLOSED -> OPEN`), retry with exponential backoff + jitter.
- **Chat Moderation (`5/5`)**: Unicode `NFKC` normalization, zero-width stripping, HTML/XSS tag rejection, English/obfuscated/Hindi/Tamil transliterated abuse & threats blocked, moderation prompt injection blocked, ordinary cricket rivalry allowed.

## 3. Production Builds Verified
- `@krikbuzz/cricket-engine build`: **Passed**
- `@krikbuzz/database build`: **Passed**
- `@krikbuzz/simulator build`: **Passed**
- `@krikbuzz/worker build`: **Passed**
- `@krikbuzz/web typecheck && build`: **Passed** (7 routes built & prerendered)

## 4. Security Audit Findings
- **JWT validation:** `HS256` algorithm, `issuer`, `audience`, and `expiresIn` strictly enforced.
- **Mass assignment / privilege escalation:** Public signup strips `role`/`isAdmin` and always writes `FAN`. Admin provisioning is CLI-only (`packages/database/src/create-admin.ts`).
- **XSS / HTML injection:** Chat rejects HTML tags (`400 HTML_NOT_ALLOWED`) and React renders messages strictly as plain text.
- **CSRF:** Cookie-authenticated mutating requests verify `Origin`/`Referer` against `CORS_ORIGIN` allowlist (`403 CSRF_REJECTED`).
- **Log redaction:** Pino logs confirmed redacting `cookie`, `set-cookie`, `authorization`, passwords, and API keys as `[REDACTED]`.
- **Secret incident resolved:** A `GEMINI_API_KEY` placed in tracked `.env.example` was caught by GitHub push protection, removed in commit `f55d801`, and local `.env` was created and verified gitignored (`.gitignore:5`). Recommend rotating that key in Google AI Studio.
- **WebSocket safety:** Strict `matchId` regex, non-negative integer `since <= 10_000_000`, `maxPayload: 64 KiB`, `bufferedAmount > 1 MiB` slow-consumer disconnect.
- **Note:** This audit is engineering verification, not a formal third-party penetration test.

## 5. Performance Audit Findings
- **No AI in critical path:** `recordBall()` commits strictly inside a PostgreSQL transaction and writes an `OutboxEvent` before returning.
- **Single serialization per gateway:** Redis Pub/Sub payloads are forwarded pre-serialized to all local sockets matching `matchId`.
- **Readiness probe timeout fixed:** `/api/ready` checks are bounded to `1500ms` so degraded dependencies return `503` promptly instead of hanging.
- **Frontend gap repair:** `useMatchSocket.ts` ignores duplicates (`seq <= lastSeq`), repairs gaps via REST, and uses jittered exponential backoff.
- **Known limitation:** `apps/api` still reflects the initial v1 Prisma schema while `packages/database` defines the normalized v2 schema (`MatchCycle`, `Innings`, `BallCommentary`, `OverResult`). Aligning `apps/api` services to `@krikbuzz/database` is the next cleanup milestone.

## 6. Blocked Live Verification & Reproduction Commands
No live PostgreSQL 16, Redis 7, load-test latency numbers, axe, or Lighthouse scores were fabricated. Run these once Docker Compose is started:

```bash
# 1. Start full stack (Postgres 16, Redis 7, api-a, api-b, simulator, worker, nginx, web)
docker compose up --build -d

# 2. Apply SQL migration & idempotent seed
pnpm db:migrate && pnpm db:seed

# 3. Run native 50-client WebSocket load & reconnect replay verifier
GATEWAY_A=ws://localhost:8080/ws GATEWAY_B=ws://localhost:8080/ws MATCH_ID=demo DURATION_MS=30000 node tests/load/ws-50-clients-native.mjs

# 4. Run k6 50-client WebSocket script
pnpm run test:load
```
