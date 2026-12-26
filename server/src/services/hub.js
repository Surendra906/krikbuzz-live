import { WebSocket, WebSocketServer } from 'ws';
import { Ball, toPublicBall } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { bus } from './bus.js';
import { buildScoreboard } from './scoreboard.js';

const PAGE = 500;                 // balls per replay query
const MAX_BUFFER = 2000;          // live messages held while a client replays
const MAX_BACKLOG_BYTES = 1_000_000; // slow client: drop it, it will reconnect and replay

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
  const rooms = new Map();      // matchId -> Set<client>
  const matchCache = new Map(); // team names / overs never change while running

  async function getMatch(id) {
    if (!matchCache.has(id)) {
      const m = await Match.findById(id).lean();
      if (!m) return null;
      matchCache.set(id, m);
    }
    return matchCache.get(id);
  }

  function sendText(c, text) {
    if (c.ws.readyState !== WebSocket.OPEN) return;
    if (c.ws.bufferedAmount > MAX_BACKLOG_BYTES) return c.ws.terminate();
    c.ws.send(text);
  }
  const send = (c, msg) => sendText(c, JSON.stringify(msg));

  function broadcast(matchId, msg) {
    const room = rooms.get(matchId);
    if (!room?.size) return;
    const text = JSON.stringify(msg); // serialised once, sent to everyone
    for (const c of room) {
      if (c.replaying) {
        if (c.buffer.length >= MAX_BUFFER) c.ws.terminate();
        else c.buffer.push(msg);
      } else {
        sendText(c, text);
      }
    }
  }

  async function replay(c) {
    const match = await getMatch(c.matchId);
    if (!match) return c.ws.close(4404, 'Match not found');

    if (c.lastSent > 0) {
      const oldest = await Ball.findOne({ matchId: c.matchId })
        .sort({ seq: 1 }).select('seq').lean();
      if (oldest && oldest.seq > c.lastSent + 1) {
        c.lastSent = oldest.seq - 1;
        send(c, { type: 'resync', seq: c.lastSent });
      }
    }

    // 1) every missed ball from the DB, in order, page by page
    for (;;) {
      const rows = await Ball.find({ matchId: c.matchId, seq: { $gt: c.lastSent } })
        .sort({ seq: 1 }).limit(PAGE).lean();
      for (const r of rows) {
        send(c, toPublicBall(r));
        c.lastSent = r.seq;
      }
      if (rows.length < PAGE) break;
      if (c.ws.readyState !== WebSocket.OPEN) return;
    }

    // 2) flush what arrived live meanwhile. Synchronous block: nothing can
    //    interleave between the flush and switching to live mode.
    for (const msg of c.buffer) {
      if (msg.type === 'ball') {
        if (msg.seq <= c.lastSent) continue; // already sent by the replay
        c.lastSent = msg.seq;
      }
      send(c, msg);
    }
    c.buffer = [];
    c.replaying = false;
    send(c, { type: 'ready', seq: c.lastSent });

    // 3) current scoreboard (the client keeps the highest seq it sees)
    const latest = await Ball.findOne({ matchId: c.matchId }).sort({ seq: -1 }).lean();
    if (latest) {
      const sb = await buildScoreboard(match, latest.game, latest.innings, latest.seq);
      send(c, { type: 'scoreboard', seq: latest.seq, ...sb });
    }
  }

  wss.on('connection', (ws, req) => {
    ws.on('error', () => {});
    const url = new URL(req.url, 'http://localhost');
    const matchId = url.searchParams.get('matchId');
    const since = Number(url.searchParams.get('since') ?? 0);
    if (!matchId || !Number.isInteger(since) || since < 0) return ws.close(1008, 'Bad matchId or since');

    const c = { ws, matchId, replaying: true, buffer: [], lastSent: since };
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(c); // join BEFORE replaying, so nothing is missed

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('close', () => rooms.get(matchId)?.delete(c));

    replay(c).catch((e) => {
      console.error('[hub] replay failed:', e.message);
      ws.close(1011, 'Replay failed');
    });
  });

  // ---- bus -> sockets ----
  bus.on('ball', async (ball) => {
    broadcast(ball.matchId, ball); // the ball goes out first, never waits for anything
    try {
      if (!rooms.get(ball.matchId)?.size) return;
      const match = await getMatch(ball.matchId);
      const sb = await buildScoreboard(match, ball.game, ball.innings, ball.seq);
      broadcast(ball.matchId, { type: 'scoreboard', seq: ball.seq, ...sb });
    } catch (e) {
      console.error('[hub] scoreboard failed:', e.message);
    }
  });

  bus.on('innings_end', (e) => broadcast(e.matchId, { type: 'innings_end', ...e }));
  bus.on('chat', (m) => broadcast(m.matchId, { type: 'chat', ...m }));
  bus.on('commentary', (m) => broadcast(m.matchId, m));
  bus.on('summary', (summary) =>
    broadcast(summary.matchId, { type: 'summary', ...summary }));
  bus.on('leaderboard', (e) => broadcast(e.matchId, { type: 'leaderboard', entries: e.entries }));

  // ---- heartbeat: drop dead connections (phones that lost signal) ----
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30_000);
  wss.on('close', () => clearInterval(beat));

  return wss;
}