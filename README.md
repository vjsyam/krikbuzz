# Krikbuzz Live

Production-quality, real-time cricket match centre powered by AI, built with Next.js App Router, Express, native WebSockets (`ws`), PostgreSQL + Prisma, Redis Pub/Sub, BullMQ, and a provider-independent AI adapter (Gemini / Groq).

## Documentation

- [PROJECT_SPEC.md](./PROJECT_SPEC.md) — Complete functional & API contract specification
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System diagrams, transactional outbox, replay-before-live WS design
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — Phased implementation checklist
- [TRACEABILITY_MATRIX.md](./TRACEABILITY_MATRIX.md) — Mapping of `M1`–`M7`, `G1`–`G2`, and bonus features to code & tests
- [AGENTS.md](./AGENTS.md) — Persistent engineering rules

## Quick Start (Docker Compose — 2 API instances + Redis + Postgres + Nginx + Worker + Web)

```bash
cp .env.example .env
docker compose up --build
```

- Web UI: `http://localhost:3000`
- Load-balanced API: `http://localhost:8080/api/health`
- WebSocket stream: `ws://localhost:8080/ws?matchId=demo&since=0`

Initialize the database schema and demo match:

```bash
pnpm db:push
SEED_ADMIN_EMAIL=admin@krikbuzz.local SEED_ADMIN_PASSWORD=ChangeMeAdmin123! pnpm db:seed
```

## Local Development

```bash
pnpm install
pnpm db:generate
pnpm --filter @krikbuzz/shared build
pnpm run typecheck
pnpm run test
pnpm run dev
```

## Load Testing (50 Concurrent WebSocket Clients)

```bash
WS_URL=ws://localhost:8080/ws?matchId=demo&since=0 k6 run tests/load/ws-50-clients.js
```
