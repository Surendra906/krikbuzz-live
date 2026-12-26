# Architecture

```mermaid
flowchart LR
  Sim[Ball simulator] -->|1 insert| DB[(MongoDB)]
  Sim -->|2 emit ball| Bus((In-process event bus))
  Bus --> Hub[WebSocket hub]
  Bus --> Comm[Commentary worker]
  Bus --> Score[Prediction scorer]
  Bus --> Summ[Innings summarizer]
  Comm -->|validated line or template| DB
  Comm --> Bus
  Score --> DB
  Hub -->|ball, scoreboard, commentary, chat, leaderboard, summary| Fans[Fans: React client]
  Fans -->|REST: auth, predict, chat, ask| API[Express API]
  API --> DB
  API -->|chat event| Bus
  Comm -. LLM calls .-> LLM[(LLM provider)]
  API -. LLM calls .-> LLM
  Summ -. LLM calls .-> LLM
```

## Data model (MongoDB)

| Collection | Key fields | Notes |
|---|---|---|
| users | email (unique), passwordHash, role | Signup always assigns `fan`; seeded admin role is server-controlled. |
| matches | _id, teams, overs, game, innings | `game` increments when the demo restarts a match. |
| balls | matchId, **seq**, game, innings, over, ball, batter, bowler, runs, extras, extraType, wicket | Unique `(matchId, seq)`; `seq` continues across games. |
| predictions | matchId, userId, game, innings, over, bucket, scored, points | Unique `(matchId, userId, game, innings, over)`. |
| chatmessages | matchId, userId, name, text | Chat messages are timestamped and retained for a bounded period. |
| commentaries | matchId, seq, text, source | Unique `(matchId, seq)`. |
| inningssummaries | matchId, game, innings, highlights[], source | Unique `(matchId, game, innings)`. |

## Realtime and reconnect

1. A client connects to `/ws?matchId&since=<lastSeq>` and joins its room before replay starts.
2. Live events arriving during replay are buffered for that client.
3. The hub replays `seq > since` from MongoDB in ordered pages of 500.
4. The buffer is flushed, skipping balls at or below `lastSent` (dedupe), then the client switches to live mode. The flush is synchronous, so nothing can interleave.
5. If retention has removed the requested sequence, the hub sends `resync` at the oldest retained ball minus one, then replays from there. The client updates its cursor without closing the socket.
6. The client also drops duplicates, reconnects on a sequence gap, uses exponential backoff with jitter, and has a silence watchdog for dead mobile connections.

The scoreboard is sent as a separate message after the ball, so scoreboard work does not delay the ball message.

## AI grounding

- **Commentary:** the model sees one delivery. Output is rejected if it includes an ungrounded number or player, a statistical claim, or a milestone. Rejected, unavailable, or slow model output falls back to a template. Generation runs off the live path behind a bounded queue, per-minute budget, timeout, and short circuit-breaker cooldown.
- **Ask the match:** code aggregates facts from stored balls. The model only phrases those facts; every number and player name in the answer must be present in them or the answer is discarded. Rule-based answers handle supported common questions, with an honest refusal for unsupported questions.
- **Moderation:** local rules (including obfuscated text) run first, then an optional LLM verdict. If the LLM is unavailable, the local-rules result stands (fail-open, a documented trade-off).
- **Summaries:** highlights are checked against innings facts, with deterministic rule-based highlights as a fallback.

## Trade-offs

- The in-process event bus, room registry, rate limiter, leaderboard cache, and simulator are process-local: the current design is single-instance.
- JWT in localStorage is simple but exposed to XSS.
- Fail-open moderation keeps chat available during an LLM outage, but some abuse may pass.
- The demo match loops by incrementing `game`; Ask and summaries are scoped to the current game.
- Retention keeps the latest 20,000 balls so the demo can run for weeks on a free database.

## What breaks first at 100,000 fans

1. **One Node process's fan-out.** Serializing once helps, but 100,000 sends per ball on one core is too much, as are file descriptors and memory per socket. Fix: multiple hub instances behind a load balancer, brokered event distribution such as Redis pub/sub, and only one simulator leader (G1).
2. **Reconnect storms.** After a blip, 100,000 clients may replay from MongoDB at once and each make REST calls. Fix: a shared replay ring buffer for recent balls, a CDN-cached REST layer where responses are cacheable, and the existing jittered backoff.
3. **Per-ball scoreboard recompute.** Re-reading the innings for every update adds database work. Fix: maintain an incremental scoreboard.
4. **Chat and rate limiting.** Process-local limits do not coordinate across instances, and high-volume chat fan-out can overload a room. Fix: shared rate-limit state, bounded moderation work, and batching or sharding chat fan-out with backpressure.
