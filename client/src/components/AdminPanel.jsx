import { useState } from 'react';
import { api } from '../api.js';

export default function AdminPanel({ matchId, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function simulate(count) {
    setBusy(true); setError(''); setMsg('');
    try {
      const { balls } = await api(`/api/matches/${matchId}/simulate`, { method: 'POST', body: { count } });
      setMsg(`Added ${balls.length} ball${balls.length === 1 ? '' : 's'}.`);
    } catch (err) {
      if (err.status === 401) return onExpired();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="admin-title">
      <h2 id="admin-title">Admin: simulate</h2>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => simulate(1)}>+1 ball</button>
        <button className="btn" disabled={busy} onClick={() => simulate(6)}>+6 balls</button>
      </div>
      <p role="status" className="muted">{msg}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}