import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function PredictionPanel({ user, matchId, latest, maxOvers, version, onExpired }) {
  const [mine, setMine] = useState([]);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState('');
  const expiredRef = useRef(onExpired);
  expiredRef.current = onExpired;
  const userId = user?.id;
  const game = latest?.game;

  useEffect(() => {
    if (!userId) { setMine([]); return; }
    let off = false;
    api(`/api/matches/${matchId}/predictions/mine`)
      .then((d) => { if (!off) setMine(d.predictions); })
      .catch((e) => { if (e.status === 401) expiredRef.current(); });
    return () => { off = true; };
  }, [userId, matchId, version, game]);

  const open = [];
  if (latest) {
    for (const over of [latest.over + 1, latest.over + 2])
      if (over < maxOvers) open.push({ innings: latest.innings, over });
  }
  const find = (innings, over) => mine.find((p) => p.innings === innings && p.over === over);

  async function pick(innings, over, bucket) {
    const key = `${innings}-${over}`;
    setBusyKey(key); setError('');
    try {
      const { prediction } = await api(`/api/matches/${matchId}/predictions`, {
        method: 'POST', body: { innings, over, bucket },
      });
      setMine((prev) => [prediction, ...prev]);
    } catch (err) {
      if (err.status === 401) return expiredRef.current();
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  const results = mine.filter((p) => p.scored).slice(0, 3);

  return (
    <section className="card" aria-labelledby="pred-title">
      <h2 id="pred-title">Predict the next over</h2>
      {!user ? (
        <p className="empty">Log in to predict runs in an over. 10 points for the right range, 3 for the next one.</p>
      ) : open.length === 0 ? (
        <p className="empty">Predictions reopen when the next innings starts.</p>
      ) : (
        open.map(({ innings, over }) => {
          const done = find(innings, over);
          return (
            <div key={`${innings}-${over}`} className="pred-row">
              <p className="pred-label">Over {over + 1} <span className="muted">· innings {innings}</span></p>
              <div className="row" role="group" aria-label={`Runs in over ${over + 1}`}>
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    className={`btn ${done?.bucket === b ? 'primary' : ''}`}
                    aria-pressed={done?.bucket === b}
                    disabled={Boolean(done) || busyKey === `${innings}-${over}`}
                    onClick={() => pick(innings, over, b)}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          );
        })
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {results.length > 0 && (
        <ul className="results" aria-label="Your recent results">
          {results.map((p) => (
            <li key={`${p.innings}-${p.over}`}>
              Over {p.over + 1}: you said {p.bucket}, actual {p.actualRuns}. <strong>+{p.points}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
