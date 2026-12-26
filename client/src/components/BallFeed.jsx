function chip(b) {
  if (b.wicket) return { text: 'W', cls: 'w' };
  if (b.extraType === 'wide') return { text: 'Wd', cls: 'x' };
  if (b.extraType === 'noball') return { text: b.runs ? `Nb+${b.runs}` : 'Nb', cls: 'x' };
  if (b.runs === 6) return { text: '6', cls: 'six' };
  if (b.runs === 4) return { text: '4', cls: 'four' };
  return { text: String(b.runs), cls: '' };
}

function describe(b) {
  if (b.wicket) return 'OUT!';
  if (b.extraType === 'wide') return 'Wide, 1 run';
  if (b.extraType === 'noball') return b.runs ? `No ball, ${b.runs} off the bat` : 'No ball, 1 run';
  if (b.runs === 6) return 'SIX!';
  if (b.runs === 4) return 'FOUR!';
  if (b.runs === 0) return 'no run';
  return b.runs === 1 ? '1 run' : `${b.runs} runs`;
}

export default function BallFeed({ balls, status, commentary = {} }) {
  return (
    <section className="card" aria-labelledby="feed-title">
      <h2 id="feed-title">Ball by ball</h2>
      {balls.length === 0 ? (
        status === 'connecting'
          ? <div className="skeleton tall" aria-busy="true" />
          : <p className="empty">No balls bowled yet.</p>
      ) : (
        <ol className="feed">
          {balls.map((b) => {
            const c = chip(b);
            return (
              <li key={b.seq}>
                <span className="over">{b.over}.{b.ball}</span>
                <span className={`chip ${c.cls}`}>{c.text}</span>
                <span className="text">
                  <strong>{b.bowler}</strong> to <strong>{b.batter}</strong>, {describe(b)}
                  {commentary[b.seq]?.text && <em className="comm">{commentary[b.seq].text}</em>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}