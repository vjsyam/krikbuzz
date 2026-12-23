# Krikbuzz Live — Foundational Infrastructure Notes

## Monorepo Layout
- `apps/web` — Next.js App Router frontend
- `apps/api` — Express REST API & native WebSocket gateway
- `apps/simulator` — Standalone continuous cricket simulator service (`@krikbuzz/simulator`)
- `apps/worker` — Standalone outbox relay & BullMQ worker service (`@krikbuzz/worker`)
- `packages/database` — Normalized PostgreSQL Prisma schema, SQL migration with CHECK constraints, idempotent seed, and DB client (`@krikbuzz/database`)
- `packages/shared` — Shared DTO types, Zod schemas, and event contracts (`@krikbuzz/shared`)
- `packages/cricket-engine` — Pure deterministic cricket rules, overs/run-rate math, prediction scoring, and factual delivery descriptions (`@krikbuzz/cricket-engine`)
- `packages/config` — Shared strict TypeScript base configs (`@krikbuzz/config`)
- `tests/contract`, `tests/integration`, `tests/load`, `tests/e2e`, `docs`, `infra`

## Health vs Readiness
- `GET /api/health` returns **exact** `{"status":"ok"}` (`200`).
- `GET /api/ready` verifies PostgreSQL (`SELECT 1`) and Redis (`PING`), returning `200` when ready or `503` when degraded.

## Database Integrity
See [migration.sql](file:///d:/krikbuzz/packages/database/prisma/migrations/0001_init/migration.sql) for PostgreSQL `CHECK` constraints enforcing nonnegative counts, valid innings numbers (`1, 2`), valid prediction points (`0, 3, 10`), distinct teams, and exact 3-element `InningsSummary.highlights` JSON arrays.

## Next Alignment Step
`packages/database` now defines the normalized v2 Prisma schema (`MatchCycle`, `Innings`, `BallCommentary`, `OverResult`, `Team`, `Player`) and `apps/simulator` / `apps/worker` compile directly against it. Before running `apps/api` against the v2 migrated database, align `apps/api/src/services/*` and `apps/api/src/routes/*` to import `@krikbuzz/database` and query the normalized relations.
