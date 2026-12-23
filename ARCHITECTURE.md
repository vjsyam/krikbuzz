# Krikbuzz Live — Architecture

## 1. System Architecture

```mermaid
flowchart LR
    Web["Next.js App Router (apps/web)"] -->|HTTP /api/*| LB["Nginx Reverse Proxy"]
    Web -->|WS /ws?matchId=...&since=...| LB
    LB --> API1["API Instance 1 (apps/api)"]
    LB --> API2["API Instance 2 (apps/api)"]
    API1 --> PG[("PostgreSQL (Source of Truth)")]
    API2 --> PG
    API1 <-->|Pub/Sub + Rate Limit| Redis[("Redis")]
    API2 <-->|Pub/Sub + Rate Limit| Redis
    API1 -->|Enqueue| Bull["BullMQ Queues"]
    API2 -->|Enqueue| Bull
    Bull --> Worker["Background Worker (outbox/commentary/summary/push)"]
    Worker --> PG
    Worker --> Redis
    Worker -->|HTTP| AI["AI Provider Adapter (Gemini / Groq)"]
```

## 2. Core Architectural Decisions

### 2.1 PostgreSQL as Durable Source of Truth
All durable state lives in PostgreSQL via Prisma ORM:
- `User` (`role`: `FAN` | `ADMIN`, `passwordHash` Argon2id)
- `Match` (`id`, `slug`, `title`, `teamA`, `teamB`, `oversLimit`, `status`, `nextSeq`, `currentInnings`, `currentOver`, `currentLegalBall`)
- `Ball` (`id`, `matchId`, `seq` unique per match, `innings`, `over`, `ballInOver`, `isLegal`, `runs`, `extras`, `extraType`, `isWicket`, `wicketType`, `batter`, `bowler`, `totalRuns`, `totalWickets`, `legalBalls`, `commentary`, `createdAt`)
- `Prediction` (`id`, `matchId`, `userId`, `innings`, `over`, `bucket`, `status` `OPEN`|`LOCKED`|`SETTLED`, `pointsAwarded`, `settledAt`)
  - Unique constraint: `@@unique([matchId, userId, innings, over])`
- `LeaderboardEntry` (`matchId`, `userId`, `points`, `correctCount`, `adjacentCount`, `totalPredictions`, `updatedAt`)
  - Unique constraint: `@@unique([matchId, userId])`
- `ChatMessage` (`id`, `matchId`, `userId`, `userName`, `text`, `moderationStatus`, `createdAt`)
- `InningsSummary` (`id`, `matchId`, `innings`, `highlights` JSON string array length 3, `model`, `generatedAt`)
- `OutboxEvent` (`id`, `matchId`, `eventType`, `payload`, `publishedAt`, `attempts`, `lastError`, `createdAt`)
- `PushSubscription` (`id`, `userId`, `matchId`, `endpoint`, `p256dh`, `auth`, `createdAt`)
- `SimulationState` (`matchId`, `running`, `intervalMs`, `targetBalls`, `updatedBy`, `updatedAt`)

### 2.2 Strictly Increasing Sequence Numbers & Transactional Outbox
When a delivery is persisted:
1. Begin a PostgreSQL transaction (`$transaction`).
2. Atomically lock the `Match` row (`SELECT ... FOR UPDATE`) and read `nextSeq`.
3. Compute cricket totals from the previous ball / match snapshot using shared deterministic rules (`computeNextBallStats`).
4. Check if this is the first delivery of a new over (`over` transitioned): atomically lock `OPEN` predictions for `(matchId, innings, over)`.
5. Insert the `Ball` with `seq = nextSeq`.
6. Increment `Match.nextSeq`, update match score columns (`totalRuns`, `totalWickets`, `legalBalls`, `currentInnings`, `currentOver`, `currentLegalBall`, `status`).
7. If an over just completed (`legalBalls % 6 === 0` or innings ended), atomically settle `LOCKED` predictions for that `(matchId, innings, over)` and upsert `LeaderboardEntry` rows with exact scoring (`10` exact, `3` adjacent, `0` miss), writing a `leaderboard` `OutboxEvent`.
8. Insert a `ball` `OutboxEvent` containing the exact serialized ball payload (`{"type":"ball","seq":...}`).
9. Commit the transaction. **Zero AI calls happen inside this transaction.**

After commit, an outbox relay (triggered immediately with a fast-path pulse AND polled continuously on a short interval by the worker/API leader) reads unpublished `OutboxEvent` rows using `FOR UPDATE SKIP LOCKED`, publishes them to Redis Pub/Sub channel `krikbuzz:match:<matchId>`, and sets `publishedAt`.

### 2.3 WebSocket Replay-Then-Live Guarantee
On `/ws?matchId=<id>&since=<n>`:
1. Register connection into a temporary `buffering` state with an ordered in-memory queue for that single socket.
2. Subscribe to the match's Redis-backed local fan-out channel (`matchHub`). Any live events arriving during step 3 are appended to the socket's buffer.
3. Query PostgreSQL for all `Ball` rows where `matchId = <id>` and `seq > since` ordered by `seq ASC`.
4. Send each missed ball in ascending `seq` order, tracking `lastSentSeq`.
5. Drain the socket buffer, dropping any event with `seq <= lastSentSeq` and sending any event with `seq > lastSentSeq` in order.
6. Transition socket to `live` state. All subsequent events forward directly with deduplication on `seq > lastSentSeq`.

This prevents both dropped events during replay and out-of-order delivery across reconnects.

### 2.4 Distributed Rate Limiting (Redis)
Match chat enforces **5 messages per rolling 10-second window** per `(userId, matchId)` using an atomic Redis Lua script over a sorted set (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `PEXPIRE`). Works identically across all API instances.

### 2.5 Async AI Pipeline (Provider-Independent)
- `AiProvider` interface in `apps/api/src/ai/provider.ts` with implementations:
  - `GeminiProvider` (REST `generateContent` using `GEMINI_API_KEY` and `GEMINI_MODEL`)
  - `GroqProvider` (OpenAI-compatible REST using `GROQ_API_KEY` and `GROQ_MODEL`)
  - `DisabledProvider` (explicitly reports `configured: false` — never fabricates AI responses and never pretends to be real AI when credentials are missing)
- **Ball Commentary (BullMQ)**: After a ball commits, a `commentary` job is enqueued. The worker calls `aiProvider.generateCommentary(ballFacts)`, persists `Ball.commentary`, and publishes a `commentary` outbox event. Ball delivery never waits for AI.
- **Chat Moderation**: Before persisting a chat message, `aiProvider.moderateChat(text)` evaluates abuse/toxicity. If flagged, returns HTTP `422`. Also fails closed on explicit profanity/slur rules so abusive payloads are reliably blocked even before external API latency or when AI provider is temporarily degraded.
- **Match Q&A**: `POST /api/matches/:id/ask` loads verified match facts (scoreboard, recent balls, wicket summary, batter/bowler aggregates, over totals) from PostgreSQL and passes them to `aiProvider.answerMatchQuestion(question, verifiedFacts)`. Refuses questions not supported by the database facts.
- **Innings Summary (G2)**: Generates **exactly three** grounded highlights referencing verified DB stats and persists them in `InningsSummary`.

### 2.6 Multi-Instance Scaling (G1)
Each API instance subscribes to Redis Pub/Sub pattern `krikbuzz:match:*` and forwards received JSON events to its local WebSocket clients for that `matchId`. Docker Compose runs `api-1` and `api-2` behind Nginx with WebSocket upgrade headers (`Upgrade`, `Connection: upgrade`).

### 2.7 Independent Match Simulator
The simulator state lives in PostgreSQL (`SimulationState`). A background loop (independent of WebSocket connections) polls/runs active matches and calls the same transactional `recordBall()` service as manual admin triggers. Restarting the simulator or API resumes from `Match.nextSeq` without ever resetting sequence numbers.
