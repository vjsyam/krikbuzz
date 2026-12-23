# Bonus Features — Technical & Manual Verification Guide

## B1: Offline-Capable Scorecard PWA
- Manifest: [manifest.webmanifest](../apps/web/public/manifest.webmanifest)
- Service worker: [sw.js](../apps/web/public/sw.js) (caches app shell & static assets only; never caches `/api/*` auth responses or mutations)
- IndexedDB cache: [offlineCache.ts](../apps/web/src/lib/offlineCache.ts) stores `match`, `balls`, and matching `cursor` atomically so cursor never advances ahead of applied state.
- Offline banner explicitly labels cached state and resumes replay on reconnect.

## B2: Wicket Web Push Notifications (VAPID)
- Endpoints:
  - `GET /api/push/public-key`
  - `POST /api/push/subscribe`
  - `DELETE /api/push/unsubscribe`
- Deduplication: Service worker uses `tag: wicket-<matchId>-<seq>` with `renotify: false` so duplicate deliveries never spawn duplicate OS notifications.
- Invalid/expired push subscriptions (`404`/`410`) are automatically deleted in `pushService.ts`.
- Never requests notification permission automatically on page load.
- **Deployment notes:** Web Push requires HTTPS in production (localhost is exempt for local testing). On iOS Safari, Web Push works only in iOS 16.4+ after adding the PWA to the Home Screen.

## B3: Voice Ask the Match
- Uses Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) in [AskMatchPanel.tsx](../apps/web/src/components/AskMatchPanel.tsx).
- Places captured transcript in the editable input box for **explicit user confirmation** before calling `POST /api/matches/:id/ask`.
- Optional `speechSynthesis` read-aloud toggle.
- Raw microphone recordings are never stored.
- Graceful fallback when the browser lacks SpeechRecognition support.

## Manual Browser Verification Checklist (Not Automated Here)
- [ ] Install PWA via browser prompt over HTTPS or `http://localhost:3000`
- [ ] Go offline in DevTools → verify cached scorecard & offline banner persist across reload
- [ ] Opt in to Wicket Alerts → trigger wicket on live backend → verify push notification click opens match
- [ ] Click Mic icon → speak question → confirm editable transcript → submit
