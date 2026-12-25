# Krikbuzz Live

Real-time cricket match centre with live ball-by-ball simulation, WebSocket replay, over predictions, a cached leaderboard, and rate-limited, moderated fan chat.

- **Local API:** `cd server && npm run dev`
- **Server Tests:** `cd server && npm test`
- **Client Build:** `cd client && npm run build`
- **Live API:** https://krikbuzz-live-qvid.onrender.com
- **Live Client:** https://krikbuzz-live-theta-blue.vercel.app

## Day 1 — Backend Core
- Express + MongoDB/Mongoose backend (`Ball`, `Match`, `User` models).
- JWT authentication with `fan` and `admin` roles.
- Continuous ball simulator and scoreboard computation.

## Day 2 — WebSocket Hub & Live Client
- WebSocket hub on `/ws?matchId=<id>&since=<seq>` attached to the HTTP server.
- Join-first replay-on-reconnect: buffers live events during DB replay, flushes in order, deduplicates by `seq`, and detects gaps/staleness.
- Separate `scoreboard` messages tagged with `seq`, plus `?tail=N` on `/api/matches/:id/balls` for fast initial loads.
- React (Vite) client under `client/` with reconnect/backoff, auth panel, and admin `POST /api/matches/:id/simulate` controls (`+1` / `+6` balls).

## Day 3 — Predictions, Leaderboard & Moderated Chat
- **Predictions & locking:** Unique `(matchId, userId, game, innings, over)` index (`409` on duplicates); data-driven locking once a ball exists for that over, with post-insert rollback to close race conditions.
- **Idempotent scoring:** Runs on the 6th legal ball or `innings_end` (`scored: false` guard); `10` pts exact bucket, `3` pts adjacent bucket, `0` otherwise.
- **Leaderboard:** Cached per match in memory, rebuilt on scoring, and broadcast over WebSockets (`leaderboard`).
- **Fan chat:** Rate-limited (`5` messages / `10s` per user, `429` + `Retry-After`) before two-layer moderation (deterministic rules in `moderationRules.js` + optional OpenAI-compatible LLM in `llm.js` with fail-open fallback; `422` when blocked).
- **Client tabs:** `Live`, `Predict` (with leaderboard), and `Chat` with reconnect catch-up.

## Environment Variables
- **Server (`server/.env`):** `PORT`, `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FAN_EMAIL`, `FAN_PASSWORD`, `BALL_INTERVAL_MS`, `DEMO_OVERS`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`.
- **Client (`client/.env` / Vercel):** `VITE_API_URL`, `VITE_WS_URL`, `VITE_MATCH_ID`.
