# Authentication & Admin Authorization — `curl` Examples

## 1. Signup (always creates `FAN` role)

```bash
curl -i -X POST http://localhost:8080/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"fan@example.com","password":"StrongPassword123!","name":"Fan One"}'
```

Response (`201`):
```json
{
  "token": "eyJ...",
  "user": { "id": "...", "email": "fan@example.com", "name": "Fan One", "role": "FAN", "createdAt": "..." }
}
```

## 2. Login

```bash
curl -i -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"fan@example.com","password":"StrongPassword123!"}'
```

## 3. Authenticated Current User (Bearer Token)

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/auth/me
```

## 4. Admin Provisioning (CLI only, never via public signup)

```bash
ADMIN_EMAIL="admin@krikbuzz.local" \
ADMIN_PASSWORD="VeryStrongAdminPassword!" \
ADMIN_NAME="Match Admin" \
pnpm --filter @krikbuzz/database admin:create
```

## 5. Admin Simulator Control

```bash
curl -i -X POST http://localhost:8080/api/matches/demo/simulate \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"start","intervalMs":2000}'
```

- Missing token → `401`
- `FAN` token → `403`
- `ADMIN` token → `200`
