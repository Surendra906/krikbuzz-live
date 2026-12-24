export default function Leaderboard({ entries, meId }) {
  return (
    <section className="card" aria-labelledby="lb-title">
      <h2 id="lb-title">Leaderboard</h2>
      {entries === null ? (
        <div className="skeleton" aria-busy="true" />
      ) : entries.length === 0 ? (
        <p className="empty">No scored predictions yet. Predict an over to get on the board.</p>
      ) : (
        <ol className="lb">
          {entries.slice(0, 10).map((e) => (
            <li key={e.userId} className={e.userId === meId ? 'me' : ''}>
              <span className="rank">{e.rank}</span>
              <span className="lb-name">{e.name}{e.userId === meId ? ' (you)' : ''}</span>
              <span className="lb-pts">{e.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
