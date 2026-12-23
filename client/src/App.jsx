import { useEffect, useState } from 'react';
import { api, MATCH_ID } from './api.js';
import { useAuth } from './hooks/useAuth.js';
import { useMatchSocket } from './hooks/useMatchSocket.js';
import ConnectionBadge from './components/ConnectionBadge.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import BallFeed from './components/BallFeed.jsx';
import AuthPanel from './components/AuthPanel.jsx';
import AdminPanel from './components/AdminPanel.jsx';

export default function App() {
  const auth = useAuth();
  const { balls, scoreboard, status, notice, loadError, retry } = useMatchSocket(MATCH_ID);
  const [match, setMatch] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    api(`/api/matches/${MATCH_ID}`, { auth: false }).then(setMatch).catch(() => {});
  }, []);

  return (
    <>
      <a className="skip" href="#main">Skip to match</a>
      <header className="top">
        <div>
          <h1>Krikbuzz Live</h1>
          <p className="muted">{match?.name ?? 'Live match centre'}</p>
        </div>
        <div className="right">
          <ConnectionBadge status={status} />
          {auth.user ? (
            <button className="link" onClick={auth.logout}>Log out ({auth.user.name})</button>
          ) : (
            <button className="link" onClick={() => setShowAuth((s) => !s)} aria-expanded={showAuth}>
              Log in
            </button>
          )}
        </div>
      </header>

      <main id="main">
        {notice && <p className={`notice ${notice.kind}`} role="status">{notice.text}</p>}

        {status === 'error' ? (
          <section className="card" role="alert">
            <p className="error">{loadError ?? 'Something went wrong.'}</p>
            <button className="btn primary" onClick={retry}>Try again</button>
          </section>
        ) : (
          <>
            <Scoreboard sb={scoreboard} status={status} />
            {!auth.user && showAuth && <AuthPanel auth={auth} onDone={() => setShowAuth(false)} />}
            {auth.user?.role === 'admin' && <AdminPanel matchId={MATCH_ID} onExpired={auth.logout} />}
            <BallFeed balls={balls} status={status} />
          </>
        )}
      </main>
    </>
  );
}