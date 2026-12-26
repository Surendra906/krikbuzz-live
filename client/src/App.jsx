import { useEffect, useState } from 'react';
import { api, MATCH_ID } from './api.js';
import { useAuth } from './hooks/useAuth.js';
import { useMatchSocket } from './hooks/useMatchSocket.js';
import ConnectionBadge from './components/ConnectionBadge.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import BallFeed from './components/BallFeed.jsx';
import AuthPanel from './components/AuthPanel.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import PredictionPanel from './components/PredictionPanel.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import Chat from './components/Chat.jsx';
import AskPanel from './components/AskPanel.jsx';
import SummaryCard from './components/SummaryCard.jsx';

const TABS = [['live', 'Live'], ['predict', 'Predict'], ['chat', 'Chat'], ['ask', 'Ask']];

export default function App() {
  const auth = useAuth();
  const sock = useMatchSocket(MATCH_ID);
  const { balls, scoreboard, status, notice, loadError, retry } = sock;
  const [match, setMatch] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [tab, setTab] = useState('live');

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
            <button className="link" onClick={() => setShowAuth((s) => !s)} aria-expanded={showAuth}>Log in</button>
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
            {sock.stale && scoreboard && (
              <p className="notice info" role="status">
                You&apos;re offline. Showing the scorecard saved at {new Date(sock.savedAt).toLocaleTimeString()}.
              </p>
            )}
            {!auth.user && showAuth && <AuthPanel auth={auth} onDone={() => setShowAuth(false)} />}

            <div className="tabs" role="tablist" aria-label="Match sections">
              {TABS.map(([id, label]) => (
                <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id}
                  aria-controls={`panel-${id}`} className={`tab ${tab === id ? 'on' : ''}`}
                  onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>

            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="panel">
              {tab === 'live' && (
                <>
                  {auth.user?.role === 'admin' && <AdminPanel matchId={MATCH_ID} onExpired={auth.logout} />}
                  <SummaryCard summary={sock.summary} />
                  <BallFeed balls={balls} status={status} commentary={sock.commentary} />
                </>
              )}
              {tab === 'predict' && (
                <>
                  <PredictionPanel
                    user={auth.user} matchId={MATCH_ID} latest={balls[0]}
                    maxOvers={scoreboard?.maxOvers ?? match?.overs ?? 0}
                    version={sock.lbVersion} onExpired={auth.logout}
                  />
                  <Leaderboard entries={sock.leaderboard} meId={auth.user?.id} />
                </>
              )}
              {tab === 'chat' && (
                <Chat user={auth.user} matchId={MATCH_ID} messages={sock.chat}
                  onSent={sock.pushChat} onExpired={auth.logout} />
              )}
              {tab === 'ask' && <AskPanel matchId={MATCH_ID} />}
            </div>
          </>
        )}
      </main>
    </>
  );
}
