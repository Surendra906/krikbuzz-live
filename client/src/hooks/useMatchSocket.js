import { useEffect, useState } from 'react';
import { api, WS_URL } from '../api.js';

const FEED_LIMIT = 300;
const CHAT_LIMIT = 200;
const TAIL = 30;
const STALE_MS = 15_000;

function mergeChat(prev, incoming) {
  const map = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()]
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.id < b.id ? -1 : 1))
    .slice(-CHAT_LIMIT);
}

function mergeCommentary(prev, incoming) {
  const next = { ...prev };
  for (const item of incoming) next[item.seq] = item;
  return Object.fromEntries(
    Object.entries(next).sort(([a], [b]) => Number(a) - Number(b)).slice(-FEED_LIMIT),
  );
}

export function useMatchSocket(matchId) {
  const [balls, setBalls] = useState([]);
  const [scoreboard, setScoreboard] = useState(null);
  const [chat, setChat] = useState([]);
  const [commentary, setCommentary] = useState({});
  const [leaderboard, setLeaderboard] = useState(null);
  const [lbVersion, setLbVersion] = useState(0);
  const [status, setStatus] = useState('connecting');
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let ws = null, retryTimer = null, noticeTimer = null;
    let closed = false, live = false, everLive = false;
    let attempt = 0, lastSeq = 0, sbSeq = -1, lastMsgAt = Date.now();

    setBalls([]); setScoreboard(null); setChat([]); setCommentary({}); setLeaderboard(null);
    setStatus('connecting'); setLoadError(null);

    const showNotice = (n) => {
      setNotice(n);
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setNotice(null), 6000);
    };

    async function refreshSide() {
      try {
        const [c, l, comments] = await Promise.all([
          api(`/api/matches/${matchId}/chat?limit=50`, { auth: false }),
          api(`/api/matches/${matchId}/leaderboard`, { auth: false }),
          api(`/api/matches/${matchId}/commentary?tail=100`, { auth: false }),
        ]);
        if (closed) return;
        setChat((prev) => mergeChat(prev, c.messages));
        setCommentary((prev) => mergeCommentary(prev, comments.commentary));
        setLeaderboard(l.leaderboard);
      } catch { /* socket updates remain available */ }
    }

    function handle(msg, sock) {
      switch (msg.type) {
        case 'ball': {
          if (msg.seq <= lastSeq) return;
          if (lastSeq !== 0 && msg.seq !== lastSeq + 1) { sock.close(); return; }
          lastSeq = msg.seq;
          setBalls((prev) => [msg, ...prev].slice(0, FEED_LIMIT));
          if (live && msg.wicket) showNotice({ kind: 'wicket', text: `WICKET! ${msg.batter} is out` });
          break;
        }
        case 'scoreboard':
          if (msg.seq >= sbSeq) { sbSeq = msg.seq; setScoreboard(msg); }
          break;
        case 'innings_end':
          if (live) {
            showNotice({
              kind: 'info',
              text: msg.result ? `Match over: ${msg.result}` : `Innings break. Target: ${msg.target}`,
            });
          }
          break;
        case 'chat':
          setChat((prev) => mergeChat(prev, [msg]));
          break;
        case 'commentary':
          setCommentary((prev) => mergeCommentary(prev, [msg]));
          break;
        case 'leaderboard':
          setLeaderboard(msg.entries);
          setLbVersion((v) => v + 1);
          break;
        case 'ready':
          live = true; everLive = true; attempt = 0;
          setStatus('live');
          refreshSide();
          break;
      }
    }

    function connect() {
      if (closed) return;
      if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
      setStatus(everLive ? 'reconnecting' : 'connecting');

      const sock = new WebSocket(`${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}`);
      ws = sock;
      lastMsgAt = Date.now();

      sock.onmessage = (e) => {
        lastMsgAt = Date.now();
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        handle(msg, sock);
      };
      sock.onerror = () => {};
      sock.onclose = (e) => {
        if (closed || ws !== sock) return;
        live = false;
        if (e.code === 4404 || e.code === 1008) {
          setStatus('error');
          setLoadError(e.reason || 'This match is not available.');
          return;
        }
        setStatus('reconnecting');
        const delay = Math.min(10_000, 500 * 2 ** attempt) + Math.random() * 300;
        attempt++;
        retryTimer = setTimeout(connect, delay);
      };
    }

    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastMsgAt > STALE_MS) ws.close();
    }, 5000);

    const onOnline = () => { clearTimeout(retryTimer); attempt = 0; connect(); };
    window.addEventListener('online', onOnline);

    (async () => {
      try {
        const { balls: tail } = await api(`/api/matches/${matchId}/balls?tail=${TAIL}`, { auth: false });
        if (closed) return;
        if (tail.length) {
          lastSeq = tail[tail.length - 1].seq;
          setBalls(tail.slice().reverse());
          setCommentary((prev) => mergeCommentary(
            prev, tail.map((ball) => ball.commentary).filter(Boolean),
          ));
        }
        connect();
      } catch (e) {
        if (!closed) { setLoadError(e.message); setStatus('error'); }
      }
    })();

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(noticeTimer);
      clearInterval(watchdog);
      window.removeEventListener('online', onOnline);
      ws?.close();
    };
  }, [matchId, retryKey]);

  return {
    balls, scoreboard, chat, commentary, leaderboard, lbVersion, status, notice, loadError,
    pushChat: (m) => setChat((prev) => mergeChat(prev, [m])),
    retry: () => setRetryKey((k) => k + 1),
  };
}
