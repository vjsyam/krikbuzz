# Krikbuzz Live — Evaluation Matrix

| ID | Requirement | Status | Key Files | Automated Tests | Remaining / Manual Notes |
| --- | --- | --- | --- | --- | --- |
| **M1** | Argon2id + JWT auth, server-enforced `FAN`/`ADMIN` | Implemented | `apps/api/src/lib/auth.ts`, `middleware/auth.ts`, `routes/auth.ts` | `apps/api/tests/api.test.ts` (15/15) | Live signup/login verified against deployed DB/API |
| **M2** | Strictly increasing `seq`, accurate cricket math | Implemented | `packages/cricket-engine/src/engine.ts`, `apps/api/src/services/matchService.ts` | `engine.test.ts` (10/10), `cricket.test.ts` (5/5) | Free hits, overs (`17 -> 2.5`), chase metrics tested |
| **M3** | <1s fan-out (50 clients), ordered replay before live | Implemented | `apps/api/src/ws/wsServer.ts`, `outboxService.ts`, `useMatchSocket.ts` | `tests/load/ws-50-clients-native.mjs`, `ws-50-clients.js` | Live 50-client report not yet run from CI |
| **M4** | 1 prediction/over, atomic lock, 10/3/0, live leaderboard | Implemented | `predictionService.ts`, `matchService.ts`, `PredictionPanel.tsx` | `predictions.test.ts` (all 9 cells) | Concurrent DB race test requires Postgres 16 |
| **M5** | Chat 5/10s Redis Lua + AI moderation `422` + fail-closed `503` | Implemented | `rateLimit.ts`, `moderation.ts`, `routes/chat.ts`, `ChatPanel.tsx` | `apps/api/tests/chat.test.ts` (5/5) | Live AI moderation requires active key |
| **M6** | Async non-blocking commentary + grounded Q&A | Implemented | `provider.ts`, `intentEngine.ts`, `resilience.ts`, `worker.ts` | `apps/api/tests/ai.test.ts` (5/5) | Prompt injection, zero-ball, circuit breaker tested |
| **M7** | Responsive UI, light/dark, a11y, states | Implemented | `apps/web/src/app/*`, `globals.css`, `TopNav.tsx`, `ScorecardTable.tsx` | `next build` (7 routes) | axe/Lighthouse manual run pending |
| **G1** | Multi-instance WS scaling via Redis Pub/Sub | Implemented | `redis.ts`, `wsServer.ts`, `docker-compose.yml`, `infra/nginx.conf` | Docker Compose `api-a`/`api-b` | Render single free instance deployed publicly |
| **G2** | AI innings summary (3 grounded highlights) | Implemented | `summaryService.ts`, `InningsSummaryCard.tsx`, `0001_init/migration.sql` | SQL `CHECK` constraint (`length = 3`) | Requires configured AI key |
| **B1** | Offline-capable scorecard PWA (IndexedDB + SW) | Implemented | `manifest.webmanifest`, `sw.js`, `offlineCache.ts` | `next build` | Manual install & offline reload check |
| **B2** | Wicket Web Push notifications (VAPID) | Implemented | `pushService.ts`, `routes/push.ts`, `PushToggle.tsx`, `sw.js` | Startup guard verified | Requires valid VAPID keys & browser opt-in |
| **B3** | Voice Ask the Match (editable transcript) | Implemented | `AskMatchPanel.tsx` | `next build` | Manual mic test on supported browser |

**Live Verified URLs:**
- Frontend: https://krikbuzz-topaz.vercel.app/matches/demo
- API Health: https://krikbuzz-rt24.onrender.com/api/health (`200 {"status":"ok"}`)
- API Ready: https://krikbuzz-rt24.onrender.com/api/ready (`200 database: up, redis: up`)
