# Contract Tests

API contract verification currently runs via Vitest + Supertest in `apps/api/tests/api.test.ts` (`pnpm run test:contract`), checking:
- `GET /api/health` exact response `{"status":"ok"}`
- `GET /api/ready` database/redis readiness response shape
- `401` on protected endpoints without Bearer token
- `403` when `FAN` role attempts `POST /api/matches/:id/simulate`
- `400` validation errors on invalid auth payloads
