# Krikbuzz Live — Persistent Engineering Instructions (`AGENTS.md`)

1. **Read Planning Docs**: At the start of every phase, review `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, and `TRACEABILITY_MATRIX.md`.
2. **PostgreSQL Is Source of Truth**: Never store durable state (balls, users, chat, predictions, leaderboard, simulation state) solely in Redis or process memory.
3. **Transactions & Consistency**: Wrap every state-changing multi-step operation (recording a ball, locking/settling predictions, updating leaderboard, writing outbox event) inside a Prisma database transaction with row-level locking where needed.
4. **Transactional Outbox**: Publish real-time events via `OutboxEvent` rows committed in the same transaction as the domain mutation, then relayed to Redis Pub/Sub.
5. **No Global In-Memory State**: Never use process-local counters for `seq` or in-memory maps for production rate limiting.
6. **Non-Blocking AI**: Never invoke AI providers inside the critical ball-generation transaction. Run ball commentary and innings summary asynchronously via BullMQ.
7. **Honest AI & Zero Fabrication**: If `GEMINI_API_KEY` or `GROQ_API_KEY` is absent, return explicit unconfigured status/errors — never fabricate AI responses, benchmark numbers, test results, or fake leaderboard entries.
8. **Strict TypeScript**: Enable `strict: true` everywhere. Avoid `any` unless genuinely unavoidable and documented. Share Zod schemas and types via `@krikbuzz/shared`.
9. **Security Hygiene**: Never expose `passwordHash`, JWT secrets, or provider API keys in responses or logs. Validate all request bodies and query params with Zod. Enforce `ADMIN` role server-side for `POST /api/matches/:id/simulate`.
10. **Exact API Contract**: Never break the paths, methods, or required JSON response fields documented in `PROJECT_SPEC.md`.
11. **Phase Gate**: At the end of each phase, run relevant tests, typecheck, and lint; update `IMPLEMENTATION_PLAN.md`; commit cleanly to git; report actual results.

