# Integration Tests

Requires running PostgreSQL 16 and Redis 7 (`docker compose up -d postgres redis`) and applied migrations (`pnpm db:migrate && pnpm db:seed`).
Verifies:
- Unique `Ball(matchId, seq)` constraint rejects duplicate sequence numbers.
- Unique `Prediction(userId, cycleId, inningsNumber, overNumber)` rejects duplicate predictions.
- `InningsSummary` CHECK constraint rejects highlight arrays whose length != 3.
