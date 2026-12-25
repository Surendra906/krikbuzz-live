# Architecture

## Day 2: live WebSocket hub

- A client joins its match room before database replay starts. Live events are buffered during replay and flushed afterward, preventing a gap between replay and live delivery.
- Replay and live delivery track the last sequence sent; duplicate balls are skipped. Clients detect sequence gaps and reconnect from their last sequence to replay missed balls.
- A heartbeat watchdog pings clients every 30 seconds and terminates connections that do not respond. Slow clients are dropped when their queued socket data exceeds 1 MB; they can reconnect and replay.
- The simulator and other producers communicate with the hub only through the in-process event bus. The hub translates bus events into WebSocket messages.

## Day 3: predictions, scoring, and chat

- Prediction uniqueness is enforced by a MongoDB compound unique index on match, user, game, innings, and over. The route checks the data-driven lock (an innings has advanced or a ball exists in the target over) both before and after insert; if the post-insert check finds a lock, it deletes the new prediction.
- Over scoring sums recorded runs and extras, then updates only predictions still marked unscored. This conditional update makes repeated scoring attempts idempotent.
- Leaderboard results are aggregated from scored predictions and cached in process per match. Scoring refreshes the cache and publishes the new leaderboard through the event bus.
- Chat validates the message, applies the per-user rate limit, then runs moderation. Rate limiting therefore happens before the potentially remote moderation request.
- Moderation has two layers: local rules block known abusive content first; when configured, the LLM classifies messages that pass those rules. If the LLM is disabled, errors, or returns an invalid verdict, moderation fails open to the local-rules result and logs LLM errors.

## Multi-instance trade-offs (G1)

The current in-memory event bus, room registry, rate limiter, leaderboard cache, and simulator are process-local; the current design is a single-instance deployment.

- Redis pub/sub can distribute events between WebSocket instances, but it is not durable replay storage. MongoDB remains the source for ball replay.
- Move rate-limit state and leaderboard caching to shared services (for example, Redis) when multiple API instances must enforce consistent limits and share fresh rankings.
- Run one simulator leader at a time, using a lease or equivalent coordination, to avoid multiple instances producing duplicate simulations.
- A single process broadcasting each chat message to 100,000 connected fans is not a realistic fanout target. That scale requires multiple WebSocket gateways, brokered event distribution, capacity/load testing, and controls such as backpressure and slow-client disconnection; Redis pub/sub alone does not provide the required client capacity.
