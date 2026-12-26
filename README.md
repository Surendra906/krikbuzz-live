# Krikbuzz Live

Real-time cricket match centre: live scoreboard, ball-by-ball feed with AI commentary,
over predictions with a leaderboard, fan chat with AI moderation, and "Ask the match".
A simulator drives an always-live demo match (`demo`), defaulting to one ball every
2.5 seconds and looping forever.

- Live app: https://krikbuzz-live.vercel.app
- API / WebSocket: https://krikbuzz-live-qvid.onrender.com
- Architecture: [ARCHITECTURE.md](ARCHITECTURE.md)

## Test logins

| Role | Email | Password |
|---|---|---|
| Admin | `admin@krikbuzz.test` | `AdminTest@123` |
| Fan | `fan@krikbuzz.test` | `FanTest` |


These are throwaway demo accounts configured through environment variables. At startup,
the server creates each account only if it does not already exist; it does not overwrite
an existing account. Anyone can also sign up as a fan.

## Run locally

Clone the repository and copy the example environment files. Fill in the required
MongoDB URI, JWT secret, test logins, and optional LLM settings; the example files
document the available variables.

```bash
git clone https://github.com/Surendra906/krikbuzz-live.git
cd krikbuzz-live
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Run the API and client in separate terminals:

```bash
cd server
npm install
npm run dev
```

```bash
cd client
npm install
npm run dev
```

The API and WebSocket server use port `4000`; Vite serves the client at
`http://localhost:5173`. Without `LLM_API_KEY`, commentary uses templates,
moderation uses local rules, Ask answers supported questions with rules, and
summaries use deterministic highlights.

## Tests

```bash
cd server
npm test                 # unit tests (scoreboard, scoring, rate limit, moderation, AI guardrails)
npm run test:contract    # black-box API + WebSocket tests against a running server
CLIENTS=50 npm run load  # 50 WebSocket clients: every ball to every client, spread in ms
```

Contract tests require `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FAN_EMAIL`, and `FAN_PASSWORD`
in the process environment. They create test users/chat/predictions and simulate a ball.

## API (contract)

`GET /api/health` · `POST /api/auth/signup` · `POST /api/auth/login` · `GET /api/matches` ·
`GET /api/matches/:id/balls?since=<seq>` · `WS /ws?matchId=&since=` ·
`POST /api/matches/:id/predictions` · `GET /api/matches/:id/leaderboard` ·
`POST /api/matches/:id/chat` · `POST /api/matches/:id/ask` ·
`POST /api/matches/:id/simulate` (admin)

Extras: `GET /api/matches/:id/commentary`, `/summaries`, `/predictions/mine`, and `/chat`;
`GET /api/matches/:id/balls?tail=N`.

## Feature status

| ID | Feature | Status |
|---|---|---|
| M1 | Auth + roles (server-enforced) | Done |
| M2 | Sequenced balls, scoreboard (legal balls only) | Done |
| M3 | WebSocket fan-out + replay on reconnect | Done, load-tested |
| M4 | Predictions, locking, scoring, leaderboard | Done |
| M5 | Chat, 5/10s rate limit, AI moderation (422) | Done |
| M6 | AI commentary per ball, grounded Ask the match | Done |
| M7 | Responsive UI, loading/empty/error states, accessibility basics | Done |
| G1 | 2 instances + Redis pub/sub | Not done (design in ARCHITECTURE.md) |
| G2 | AI innings summary, 3 highlights | Done |
| Bonus | PWA with offline scorecard | Done |

## AI usage log

## AI usage log
- Tools used: Claude (design, architecture notes, and code scaffolding), GitHub Copilot / Copilot CLI (code review, audit checks, and repo hygiene), plus my own manual verification and testing.
- Where AI wrote code: Drafted scaffolding for server services/routes/tests (`commentaryRules.js`, `commentary.js`, `facts.js`, `askRules.js`, `ask.js`, `summaryRules.js`, `summary.js`, `retention.js`, contract/load scripts) and client UI/PWA updates (`useMatchSocket.js`, `AskPanel.jsx`, `SummaryCard.jsx`, `vite.config.js`). I reviewed and can explain: the WebSocket replay/dedupe/resync flow (`hub.js` and `useMatchSocket.js`), auth/role enforcement, DB retention pruning, AI grounding/fallback paths, and the 100k-fan bottlenecks.
- AI features in the product: Configured LLM provider/model (set via server env vars; verify exact active model name in your provider console before submitting) for per-ball commentary, chat moderation, "Ask the match", and innings summaries—with deterministic/rule-based fallbacks when no key is set or when limits trigger.
- Guardrails: See [ARCHITECTURE.md](ARCHITECTURE.md) ("AI grounding")—single-delivery commentary validation and template fallback, code-computed `buildFacts()` JSON with post-answer number/name checks and refusals for "Ask the match", fail-open moderation fallback, bounded queues, timeouts, per-minute budget caps, and a 30s circuit breaker.
- Things I changed or fixed myself: Configured deployment and environment wiring across Render and Vercel (including Deployment Protection/CORS checks), updated `.gitignore` to exclude local artifacts like `server/load-test-live.txt` without deleting them, and ran contract, load, incognito, and offline PWA checks.