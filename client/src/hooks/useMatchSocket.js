import { useEffect, useState } from 'react';
import { api, WS_URL } from '../api.js';

const FEED_LIMIT = 300;
const CHAT_LIMIT = 200;
const TAIL = 30;
const STALE_MS = 15_000;

const snapKey = (id) => `kk_snap_${id}`;

function loadSnap(id) {
  try {
    const snapshot = JSON.parse(localStorage.getItem(snapKey(id)));
    return snapshot?.scoreboard ? snapshot : null;
  } catch {
    return null;
  }
}

function saveSnap(id, scoreboard, balls) {
  try {
    localStorage.setItem(snapKey(id), JSON.stringify({
      scoreboard, balls: balls.slice(0, 30), at: Date.now(),
    }));
  } catch {
    // Storage may be blocked or full; the live UI remains usable.
  }
}

function mergeChat(prev, incoming) {
  const map = new Map(prev.map((message) => [message.id, message]));
  for (const message of incoming) map.set(message.id, message);
  return [...map.values()]
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.id < b.id ? -1 : 1))
    .slice(-CHAT_LIMIT);
}

function mergeCommentary(prev, items) {
  const next = { ...prev };
  for (const item of items) {
    const commentary = item && typeof item === 'object' ? item : null;
    if (commentary?.text && commentary.seq != null) next[commentary.seq] = commentary;
  }
  const keys = Object.keys(next).map(Number).sort((a, b) => a - b);
  if (keys.length > 600)
    keys.slice(0, keys.length - 500).forEach((seq) => delete next[seq]);
  return next;
}

const newer = (previous, incoming) =>
  !previous || incoming.game > previous.game ||
  (incoming.game === previous.game && incoming.innings > previous.innings);

export function useMatchSocket(matchId) {
  const [balls, setBalls] = useState([]);
  const [scoreboard, setScoreboard] = useState(null);
  const [commentary, setCommentary] = useState({});
  const [chat, setChat] = useState([]);
  const [leaderboard, setLeaderboard] = useState(null);
  const [lbVersion, setLbVersion] = useState(0);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [stale, setStale] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let ws = null, retryTimer = null, noticeTimer = null;
    let closed = false, live = false, everLive = false, booted = false;
    let attempt = 0, bootAttempt = 0, lastSeq = 0, sbSeq = -1, lastMsgAt = Date.now();

    const snapshot = loadSnap(matchId);
    lastSeq = snapshot?.balls?.[0]?.seq ?? 0;
    sbSeq = snapshot?.scoreboard?.seq ?? -1;
    setBalls(snapshot?.balls ?? []);
    setScoreboard(snapshot?.scoreboard ?? null);
    setStale(Boolean(snapshot));
    setSavedAt(snapshot?.at ?? null);
    setCommentary({});
    setChat([]);
    setLeaderboard(null);
    setSummary(null);
    setStatus('connecting');
    setLoadError(null);

    const showNotice = (nextNotice) => {
      setNotice(nextNotice);
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setNotice(null), 6000);
    };

    async function refreshSide() {
      try {
        const [chatResult, leaderboardResult, commentaryResult, summaryResult] = await Promise.all([
          api(`/api/matches/${matchId}/chat?limit=50`, { auth: false }),
          api(`/api/matches/${matchId}/leaderboard`, { auth: false }),
          api(`/api/matches/${matchId}/commentary?tail=100`, { auth: false }),
          api(`/api/matches/${matchId}/summaries`, { auth: false }),
        ]);
        if (closed) return;
        setChat((prev) => mergeChat(prev, chatResult.messages));
        setLeaderboard(leaderboardResult.leaderboard);
        setCommentary((prev) => mergeCommentary(prev, commentaryResult.commentary));
        const latestSummary = summaryResult.summaries[0];
        if (latestSummary)
          setSummary((prev) => (newer(prev, latestSummary) ? latestSummary : prev));
      } catch {
        // Socket updates keep these side panels current when a refresh fails.
      }
    }

    function handle(message, socket) {
      switch (message.type) {
        case 'ball':
          if (message.seq <= lastSeq) return;
          if (lastSeq !== 0 && message.seq !== lastSeq + 1) { socket.close(); return; }
          lastSeq = message.seq;
          setBalls((prev) => [message, ...prev].slice(0, FEED_LIMIT));
          if (live && message.wicket)
            showNotice({ kind: 'wicket', text: `WICKET! ${message.batter} is out` });
          break;
        case 'resync':
          lastSeq = message.seq;
          setBalls((prev) => prev.filter((ball) => ball.seq > message.seq));
          break;
        case 'scoreboard':
          if (message.seq >= sbSeq) {
            sbSeq = message.seq;
            setScoreboard(message);
            setStale(false);
          }
          break;
        case 'innings_end':
          if (live) {
            showNotice({
              kind: 'info',
              text: message.result ? `Match over: ${message.result}` : `Innings break. Target: ${message.target}`,
            });
          }
          break;
        case 'summary':
          setSummary((prev) => (newer(prev, message) ? message : prev));
          break;
        case 'commentary':
          setCommentary((prev) => mergeCommentary(prev, [message]));
          break;
        case 'chat':
          setChat((prev) => mergeChat(prev, [message]));
          break;
        case 'leaderboard':
          setLeaderboard(message.entries);
          setLbVersion((version) => version + 1);
          break;
        case 'ready':
          live = true;
          everLive = true;
          attempt = 0;
          setStatus('live');
          refreshSide();
          break;
      }
    }

    function connect() {
      if (closed) return;
      if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
      setStatus(everLive ? 'reconnecting' : 'connecting');

      const socket = new WebSocket(`${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}`);
      ws = socket;
      lastMsgAt = Date.now();

      socket.onmessage = (event) => {
        lastMsgAt = Date.now();
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        handle(message, socket);
      };
      socket.onerror = () => {};
      socket.onclose = (event) => {
        if (closed || ws !== socket) return;
        live = false;
        if (event.code === 4404 || event.code === 1008) {
          setStatus('error');
          setLoadError(event.reason || 'This match is not available.');
          return;
        }
        setStatus('reconnecting');
        const delay = Math.min(10_000, 500 * 2 ** attempt) + Math.random() * 300;
        attempt++;
        retryTimer = setTimeout(connect, delay);
      };
    }

    async function bootstrap() {
      try {
        const { balls: tail } = await api(`/api/matches/${matchId}/balls?tail=${TAIL}`, { auth: false });
        if (closed) return;
        booted = true;
        if (tail.length) {
          lastSeq = tail[tail.length - 1].seq;
          setBalls(tail.slice().reverse());
          const comments = tail
            .map((ball) => typeof ball.commentary === 'string'
              ? { seq: ball.seq, text: ball.commentary }
              : ball.commentary)
            .filter(Boolean);
          setCommentary((prev) => mergeCommentary(prev, comments));
        }
        connect();
      } catch (error) {
        if (closed) return;
        if (snapshot) {
          setStatus('reconnecting');
          retryTimer = setTimeout(bootstrap, Math.min(10_000, 1000 * 2 ** bootAttempt++));
        } else {
          setLoadError(error.message);
          setStatus('error');
        }
      }
    }

    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastMsgAt > STALE_MS) ws.close();
    }, 5000);

    const onOnline = () => {
      clearTimeout(retryTimer);
      attempt = 0;
      bootAttempt = 0;
      if (booted) connect();
      else bootstrap();
    };
    window.addEventListener('online', onOnline);

    bootstrap();

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(noticeTimer);
      clearInterval(watchdog);
      window.removeEventListener('online', onOnline);
      ws?.close();
    };
  }, [matchId, retryKey]);

  useEffect(() => {
    if (!scoreboard || stale) return;
    const timer = setTimeout(() => saveSnap(matchId, scoreboard, balls), 1500);
    return () => clearTimeout(timer);
  }, [scoreboard, balls, stale, matchId]);

  return {
    balls, scoreboard, commentary, chat, leaderboard, lbVersion, summary,
    status, stale, savedAt, notice, loadError,
    pushChat: (message) => setChat((prev) => mergeChat(prev, [message])),
    retry: () => setRetryKey((key) => key + 1),
  };
}
