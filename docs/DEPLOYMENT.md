# Krikbuzz Live — Production Deployment Guide

> **Status:** Deployment configurations are prepared. No public deployment URLs are claimed because hosting account credentials (Vercel, Railway/Fly.io, managed Postgres/Redis) are required to execute the live deploy.

## 1. Recommended Topology

| Service | Hosting | Reason |
| --- | --- | --- |
| `apps/web` | **Vercel** | Edge-cached Next.js App Router frontend over HTTPS |
| `api-a`, `api-b` | **Railway / Render / Fly.io** (always-on container) | Native WebSocket (`ws`) support, no serverless cold starts |
| `simulator` | **Railway / Render / Fly.io** (always-on worker) | Continuous 2s ball generation independent of browser clients |
| `worker` | **Railway / Render / Fly.io** (always-on worker) | Outbox relay + BullMQ async AI & push notification jobs |
| PostgreSQL 16 | **Managed Postgres** (Neon / Supabase / Railway) | Durable source of truth with automated daily backups |
| Redis 7 | **Managed Redis** (Railway / Upstash TCP / Redis Cloud) | Pub/Sub + BullMQ (`maxmemory-policy noeviction`, AOF persistence) |

> **Important:** Do **not** deploy `simulator` or `/ws` gateways to serverless functions (AWS Lambda / Vercel Functions) — they require persistent processes and long-lived WebSocket connections.

## 2. Production Environment Variables

Configure these in the hosting dashboard (never commit `.env` or expose server secrets via `NEXT_PUBLIC_*`):

### Backend (`api-a`, `api-b`, `simulator`, `worker`)
- `NODE_ENV=production`
- `DATABASE_URL=postgresql://...` (with pooled connection limit sized across replicas)
- `REDIS_URL=redis://...` (TLS `rediss://` in managed clouds)
- `JWT_SECRET=<32+ random bytes>`
- `JWT_ISSUER=krikbuzz-live`
- `JWT_AUDIENCE=krikbuzz-live-users`
- `CORS_ORIGIN=https://<your-vercel-domain>`
- `TRUST_PROXY=1`
- `AI_PROVIDER=gemini` (or `groq`)
- `GEMINI_API_KEY=<server-only-secret>`
- `VAPID_PUBLIC_KEY=...` / `VAPID_PRIVATE_KEY=...` / `VAPID_SUBJECT=mailto:ops@krikbuzz.local`

### Frontend (`apps/web` on Vercel)
- `NEXT_PUBLIC_API_URL=https://<your-api-domain>`
- `NEXT_PUBLIC_WS_URL=wss://<your-api-domain>/ws`
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public-vapid-key>`

## 3. Safe Database Release Migrations

Run migrations **once** as a controlled release step before rolling out new API instances. Never reset production data:

```bash
pnpm --filter @krikbuzz/database migrate:deploy
pnpm --filter @krikbuzz/database seed   # idempotent: creates demo match & squads only
```

Provision an admin explicitly via CLI (never public signup):

```bash
ADMIN_EMAIL="admin@yourdomain.com" \
ADMIN_PASSWORD="<strong-12+-char-password>" \
pnpm --filter @krikbuzz/database admin:create
```

## 4. Backup & Restore

```bash
# Backup
pg_dump "$DATABASE_URL" -Fc -f krikbuzz-backup-$(date +%Y%m%d).dump

# Restore (verify on staging first!)
pg_restore --clean --if-exists -d "$TARGET_DATABASE_URL" krikbuzz-backup-YYYYMMDD.dump
```

## 5. Post-Deployment Smoke Test Checklist
- [ ] `GET https://<api>/api/health` returns exact `{"status":"ok"}`
- [ ] `GET https://<api>/api/ready` returns `200` with `database: "up"` and `redis: "up"`
- [ ] Public frontend loads the live `"demo"` scoreboard without authentication
- [ ] Signup, login, logout, and `/api/auth/me` work
- [ ] Native `wss://<api>/ws?matchId=demo&since=0` streams strictly increasing `seq`
- [ ] Disconnect + reconnect with `since=<lastSeq>` replays every missed ball before live events
- [ ] Prediction submit, lock, settle, and leaderboard update work
- [ ] Chat rate limit (`429`) and moderation (`422`) work
- [ ] Grounded Ask the Match returns verified facts and refuses prompt injection
- [ ] 50-client test (`tests/load/ws-50-clients-native.mjs`) passes `< 1s` latency
