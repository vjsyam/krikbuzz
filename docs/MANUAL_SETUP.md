# Manual Setup Checklist (External Actions Only)

Run `node scripts/verify-env.mjs` anytime to check which variables are configured (never prints secret values).

## 1. Add Cricbuzz RapidAPI Key (Required for Real Matches & Dynamic IPL)
- **Local file:** `.env` → `CRICBUZZ_API_KEY=<your-rapidapi-key>`
- **Render dashboard:** `krikbuzz-rt24` → Environment → `CRICBUZZ_API_KEY`
- **Host:** `CRICBUZZ_API_HOST=cricbuzz-cricket.p.rapidapi.com`
- **Verification** — Check the application owning the key is subscribed to this exact RapidAPI product. Verify `available: true` on /api/cricket/live, /api/cricket/upcoming, /api/cricket/recent and /api/ipl/seasons. A configured key can still receive HTTP 403. The IPL 2026 archive works independently.

## 2. Optional: Enable CricketData.org Fallback
- **Status:** Optional (`CRICAPI_ENABLED=false` by default).
- Set `CRICAPI_ENABLED=true` and `CRICAPI_KEY=<key>` (default conservative daily cap: `90/day`).

## 3. Fix Render Gemini Key / Model (For Live AI Moderation)
- Live evaluator check showed `POST /api/matches/demo/chat` returning `503` (fail-closed) when calling Gemini moderation on Render.
- Verify `AI_PROVIDER=gemini`, `GEMINI_API_KEY` (valid active key), and `GEMINI_MODEL=gemini-3.8-flash` in Render Environment Variables.

## 4. Optional: Wicket Web Push VAPID Keys
- Run `npx web-push generate-vapid-keys`.
- Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` to the API and worker. The browser requests the public key through `/api/push/public-key`.

## 5. Manual Browser Bonus Checks
- Install PWA via browser prompt over HTTPS (`https://krikbuzz-topaz.vercel.app`).
- Toggle Offline in DevTools → reload `/matches/demo` → verify cached scorecard displays.
- Click Mic icon in Ask the Match → grant permission → speak → review transcript → submit.
