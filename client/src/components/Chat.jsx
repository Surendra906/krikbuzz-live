import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

export default function Chat({ user, matchId, messages, onSent, onExpired }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const stick = useRef(true);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const el = listRef.current;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setError('');
    try {
      const { message } = await api(`/api/matches/${matchId}/chat`, { method: 'POST', body: { text: t } });
      onSent(message);
      setText('');
      stick.current = true;
    } catch (err) {
      if (err.status === 401) return onExpired();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="chat-title">
      <h2 id="chat-title">Fan chat</h2>
      <div className="chat-list" ref={listRef} onScroll={onScroll} role="log" aria-live="polite" tabIndex={0}>
        {messages.length === 0 ? (
          <p className="empty">No messages yet. Say something about the match!</p>
        ) : (
          messages.map((m) => (
            <p key={m.id} className="chat-msg">
              <strong>{m.name}</strong> {m.text}
            </p>
          ))
        )}
      </div>
      {user ? (
        <form className="chat-form" onSubmit={send}>
          <input
            aria-label="Chat message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={280}
            placeholder="Type a message"
            autoComplete="off"
          />
          <button className="btn primary" disabled={busy || !text.trim()}>Send</button>
        </form>
      ) : (
        <p className="muted">Log in to join the chat.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
