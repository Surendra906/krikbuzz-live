import { useEffect, useState } from 'react';
import { api, WS_URL } from '../api.js';

const FEED_LIMIT = 300;
const TAIL = 30;
const STALE_MS = 15_000; // balls arrive every ~2.5s; silence this long = dead socket

export function useMatchSocket(matchId) {
  const [balls, setBalls] = useState([]);        // newest first
  const [scoreboard, setScoreboard] = useState(null);
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | error
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let ws = null, retryTimer = null, noticeTimer = null;
    let closed = false, live = false, everLive = false;
    let attempt = 0, lastSeq = 0, sbSeq = -1, lastMsgAt = Date.now();

    setBalls([]); setScoreboard(null); setStatus('connecting'); setLoadError(null);

    const showNotice = (n) => {
      setNotice(n);
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setNotice(null), 6000);
    };

    function handle(msg, sock) {
      switch (msg.type) {
        case 'ball': {
          if (msg.seq <= lastSeq) return; // duplicate: ignore
          if (lastSeq !== 0 && msg.seq !== lastSeq + 1) { sock.close(); return; } // gap: reconnect + replay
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
        case 'ready':
          live = true; everLive = true; attempt = 0;
          setStatus('live');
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
      sock.onerror = () => {}; // onclose always follows
      sock.onclose = (e) => {
        if (closed || ws !== sock) return;
        live = false;
        if (e.code === 4404 || e.code === 1008) {
          setStatus('error');
          setLoadError(e.reason || 'This match is not available.');
          return;
        }
        setStatus('reconnecting');
        const delay = Math.min(10_000, 500 * 2 ** attempt) + Math.random() * 300; // backoff + jitter
        attempt++;
        retryTimer = setTimeout(connect, delay);
      };
    }

    // Phones can lose signal without a close event: detect silence ourselves
    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastMsgAt > STALE_MS) ws.close();
    }, 5000);

    const onOnline = () => { clearTimeout(retryTimer); attempt = 0; connect(); };
    window.addEventListener('online', onOnline);

    (async () => {
      try {
        // First paint: last few balls over REST, then the socket continues from there
        const { balls: tail } = await api(`/api/matches/${matchId}/balls?tail=${TAIL}`, { auth: false });
        if (closed) return;
        if (tail.length) {
          lastSeq = tail[tail.length - 1].seq;
          setBalls(tail.slice().reverse());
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

  return { balls, scoreboard, status, notice, loadError, retry: () => setRetryKey((k) => k + 1) };
}