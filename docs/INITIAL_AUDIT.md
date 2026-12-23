# Initial audit • 23 December 2026

The public Vercel site opened India vs Australia on every match route. Render /api/ready reported both stores up on api-a. Its public match list contained only demo, completed at 203/8 chasing 205, seq 254. The socket badge said LIVE and the UI offered over 21. Code used socket connectivity for match status, ignored the route ID, seeded a single stopped simulation and terminated at full time. No build identifier established production revision parity.

| Area | Finding and consequence |
|---|---|
| Working | Native JSON sockets, PostgreSQL match locks, bearer roles, Argon2id, Redis Lua rate limiting, score math, session cookie issuance and transactional chat are present. The homepage loaded 254 persisted balls. |
| Live feed | Two independent API timers scheduled against local maps. No cycle in uniqueness keys. An early chase could miss settlement. A late outbox batch could advance a socket past a missing ball. |
| Data | IPL showed provider HTTP 403 on every tab. A separate check of the local key returned a subscription denial. The host matches RapidAPI's published example. Hosted credential identity is unknown. Public lists were unused. No runtime reference to the retired service remained. The original team detail API did not exist. |
| Client | Mobile hid navigation. Following could not add matches. IPL rendered raw JSON on success. Login always went to demo. Partial offline data truncated innings. The original E2E selectors were obsolete. |
| AI | The configured local model was absent from Gemini model discovery. No visible summary at full time. Commentary and summaries bypassed the outbox. Ask used a deterministic allowlist. Worker deployment and live delivery were unverified. |
| Ops | The API and experimental simulator generated incompatible Prisma clients. Baseline workspace typecheck failed. Compose referred to binaries missing from the API image. No API migration history was present. Redis 3.0.504 on Windows cannot run BullMQ. No PostgreSQL listener on 5432. |
| Performance | Existing native test included replay age in delivery metrics and could pass with zero samples. Public history would grow indefinitely once looping. No valid public benchmark was available. |

Earlier local work in this recovery session produced a passing web build, 47 package tests and a browser-checked 74-match IPL archive. These checks did not exercise a live backend. Final evidence and gaps are recorded separately in TEST_REPORT.md.
