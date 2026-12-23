# Krikbuzz Live — Architecture

## 1. System Architecture

```mermaid
flowchart LR
    Web["Next.js App Router (apps/web)"] -->|HTTPS /api/*| LB["Reverse Proxy / Nginx"]
    Web -->|WSS /ws?matchId=demo&since=N| LB
    LB --> APIA["API Gateway A"]
    LB --> APIB["API Gateway B"]
    APIA --> PG[("PostgreSQL 16 (Source of Truth)")]
    APIB --> PG
    APIA <-->|Pub/Sub + Lua Rate Limit| Redis[("Redis 7")]
    APIB <-->|Pub/Sub + Lua Rate Limit| Redis
    Sim["Simulator"] -->|TX + OutboxEvent| PG
    Worker["Worker"] -->|FOR UPDATE SKIP LOCKED| PG
    Worker -->|Publish| Redis
    Worker -->|BullMQ| AI["Gemini / Groq Adapter"]
```

## 2. Ball Generation & Publication

```mermaid
sequenceDiagram
    participant Sim as Simulator / Admin
    participant PG as PostgreSQL
    participant Outbox as Outbox Relay
    participant Redis as Redis Pub/Sub
    participant WS as API Gateways
    participant Client as Browsers

    Sim->>PG: BEGIN; SELECT Match FOR UPDATE
    Sim->>PG: Lock OPEN predictions (if over start)
    Sim->>PG: INSERT Ball (seq = nextSeq)
    Sim->>PG: Settle predictions & leaderboard (if over end)
    Sim->>PG: INSERT OutboxEvent (type="ball", seq)
    Sim->>PG: COMMIT (zero AI calls inside TX)
    Outbox->>PG: SELECT OutboxEvent FOR UPDATE SKIP LOCKED
    Outbox->>Redis: PUBLISH krikbuzz:match:demo
    Outbox->>PG: UPDATE OutboxEvent SET publishedAt = now()
    Redis-->>WS: pmessage krikbuzz:match:demo
    WS-->>Client: Pre-serialized JSON frame
```

## 3. WebSocket Reconnect Replay

```mermaid
sequenceDiagram
    participant C as Client (since=42)
    participant WS as API Gateway
    participant PG as PostgreSQL
    participant R as Redis Buffer

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>R: Register client in REPLAYING state (bounded buffer)
    WS->>PG: Read Match durable high-watermark (e.g. 48)
    WS->>PG: SELECT Ball WHERE seq > 42 AND seq <= 48 ORDER BY seq ASC
    WS-->>C: Send balls 43..48 + replay_complete
    WS->>R: Drain buffered live events (dedupe seq <= 48)
    WS->>WS: Switch atomically to LIVE state
```

## 4. Prediction Locking Transaction

```mermaid
flowchart TD
    A["POST /api/matches/:id/predictions"] --> B["BEGIN TX + SELECT Match FOR UPDATE"]
    B --> C{"Existing Ball or over started?"}
    C -->|Yes| D["ROLLBACK -> HTTP 409 OVER_LOCKED"]
    C -->|No| E{"Unique prediction exists?"}
    E -->|Yes| F["ROLLBACK -> HTTP 409 DUPLICATE_PREDICTION"]
    E -->|No| G["INSERT Prediction (OPEN) + COMMIT -> 201"]
```

## 5. Asynchronous AI Commentary & Grounded Q&A

```mermaid
flowchart LR
    Ball["Committed Ball"] --> Queue["BullMQ krikbuzz-commentary"]
    Queue --> Worker["AI Worker (CircuitBreaker + Retry)"]
    Worker --> Provider["Gemini / Groq Adapter"]
    Provider --> DB["Persist Commentary"]
    DB --> Pub["Publish commentary event (does not advance ball seq)"]

    Q["POST /api/matches/:id/ask"] --> Filter["Injection / Policy Filter"]
    Filter -->|Blocked| Refuse["Explicit Refusal"]
    Filter -->|Allowed| Facts["Verified DB Match Facts"]
    Facts --> Intent["Allowlisted Deterministic Intent Engine"]
    Intent --> Answer["Grounded Answer + asOfSeq"]
```

## 6. Distributed Chat Moderation

```mermaid
flowchart TD
    M["POST /api/matches/:id/chat"] --> Norm["Unicode NFKC + Length + No-HTML Check"]
    Norm --> RL["Redis Lua Rolling 10s / 5 Attempts"]
    RL -->|Exceeded| R429["HTTP 429 + Retry-After"]
    RL -->|Allowed| Mod["Layered Moderation (Deterministic + AI)"]
    Mod -->|Provider Down| R503["HTTP 503 Fail Closed"]
    Mod -->|Blocked| R422["HTTP 422 Never Broadcast"]
    Mod -->|Allowed| TX["Persist ChatMessage + OutboxEvent"]
```

## Why PostgreSQL + Redis Pub/Sub + Transactional Outbox

- **PostgreSQL is the durable source of truth:** Balls, predictions, chat, leaderboard, and `OutboxEvent` rows survive restarts and enforce strict uniqueness/CHECK constraints.
- **Redis Pub/Sub provides low-latency fan-out:** Avoids polling Postgres per connected socket while keeping both API instances synchronized.
- **Transactional Outbox guarantees reliability:** A ball is never published if its DB transaction rolls back, and duplicate Pub/Sub publications after a crash before marking `publishedAt` are safely deduplicated by `seq` on both gateway and client.
