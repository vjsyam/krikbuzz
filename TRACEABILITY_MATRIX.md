# Requirements Traceability Matrix

| ID | Requirement | Implementation Files | Tests / Verification |
| --- | --- | --- | --- |
| **M1** | Secure JWT + Argon2id auth, server-enforced `fan`/`admin` roles | `apps/api/src/lib/auth.ts`, `apps/api/src/middleware/auth.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/routes/simulate.ts` | `apps/api/tests/auth.test.ts` |
| **M2** | Strictly increasing `seq`, accurate runs/wickets/legal-ball overs/run rate | `packages/shared/src/cricket.ts`, `apps/api/prisma/schema.prisma`, `apps/api/src/services/matchService.ts` | `packages/shared/src/cricket.test.ts`, `apps/api/tests/match.test.ts` |
| **M3** | <1s fan-out (50 clients), ordered replay before live balls on reconnect | `apps/api/src/ws/wsServer.ts`, `apps/api/src/services/outboxService.ts`, `apps/api/src/lib/redis.ts`, `apps/web/src/hooks/useMatchSocket.ts` | `apps/api/tests/ws-replay.test.ts`, `tests/load/ws-50-clients.js` |
| **M4** | One prediction/fan/over, atomic lock on over start, 10/3/0 scoring, live leaderboard | `packages/shared/src/predictions.ts`, `apps/api/src/services/predictionService.ts`, `apps/api/src/routes/predictions.ts`, `apps/web/src/components/PredictionPanel.tsx` | `packages/shared/src/predictions.test.ts`, `apps/api/tests/predictions.test.ts` |
| **M5** | Real-time chat, 5 msgs / rolling 10s (Redis), AI moderation HTTP 422 | `apps/api/src/lib/rateLimit.ts`, `apps/api/src/ai/provider.ts`, `apps/api/src/routes/chat.ts`, `apps/web/src/components/ChatPanel.tsx` | `apps/api/tests/chat.test.ts` |
| **M6** | Async 1-line AI commentary (non-blocking BullMQ), grounded Q&A refusing unsupported questions | `apps/api/src/ai/provider.ts`, `apps/api/src/queues/worker.ts`, `apps/api/src/routes/ask.ts`, `apps/web/src/components/AskMatchPanel.tsx` | `apps/api/tests/ai.test.ts` |
| **M7** | Responsive mobile-first UI, loading/empty/error/reconnecting/offline states, a11y | `apps/web/src/app/page.tsx`, `apps/web/src/components/*`, `apps/web/src/app/globals.css` | `apps/web/tests/e2e/match-centre.spec.ts` |
| **G1** | WS scaling across 2 API instances via Redis Pub/Sub | `apps/api/src/lib/redis.ts`, `apps/api/src/ws/wsServer.ts`, `docker-compose.yml`, `infra/nginx.conf` | Docker Compose 2-instance config + Redis Pub/Sub fan-out test |
| **G2** | AI innings summary with exactly 3 grounded highlights | `apps/api/src/services/summaryService.ts`, `apps/api/src/routes/summary.ts`, `apps/web/src/components/InningsSummaryCard.tsx` | `apps/api/tests/ai.test.ts` |
| **B1** | Wicket push notifications (Web Push VAPID) | `apps/api/src/services/pushService.ts`, `apps/api/src/routes/push.ts`, `apps/web/public/sw.js`, `apps/web/src/components/PushToggle.tsx` | `apps/api/tests/push.test.ts` + service worker registration |
| **B2** | Offline-capable scorecard PWA | `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, `apps/web/src/lib/offlineCache.ts`, `apps/web/src/components/OfflineBanner.tsx` | Production build + offline state check |
| **B3** | Voice-based Ask the Match | `apps/web/src/components/AskMatchPanel.tsx` (Web Speech API `SpeechRecognition` + `speechSynthesis`) | Component/E2E fallback & UX check |
