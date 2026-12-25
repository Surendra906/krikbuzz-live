export default function Scoreboard({ sb, status }) {
  if (!sb) {
    return (
      <section className="card" aria-label="Scoreboard" aria-busy={status === 'connecting'}>
        {status === 'connecting'
          ? <div className="skeleton" />
          : <p className="empty">Waiting for the first ball…</p>}
      </section>
    );
  }

  const need = sb.target != null ? sb.target - sb.runs : null;
  const ballsLeft = sb.maxOvers * 6 - sb.legalBalls;
  const cappedLegalBalls = Math.min(sb.legalBalls, sb.maxOvers * 6);
  const oversDisplay = `${Math.floor(cappedLegalBalls / 6)}.${cappedLegalBalls % 6}`;
  const ballsLeftDisplay = Math.max(0, ballsLeft);

  return (
    <section className="card" aria-label="Scoreboard">
      <p className="team">
        {sb.battingTeam} <span className="muted">· Innings {sb.innings}</span>
      </p>
      <p className="score" aria-label={`${sb.runs} for ${sb.wickets}`}>
        {sb.runs}<span className="slash">/</span>{sb.wickets}
      </p>
      <dl className="stats">
        <div><dt>Overs</dt><dd>{oversDisplay} / {sb.maxOvers}</dd></div>
        <div><dt>Run rate</dt><dd>{sb.runRate.toFixed(2)}</dd></div>
        <div><dt>Extras</dt><dd>{sb.extras}</dd></div>
      </dl>
      {need !== null && (
        <p className="chase">
          {need > 0 ? `Need ${need} from ${ballsLeftDisplay} balls` : `Target of ${sb.target} reached`}
        </p>
      )}
    </section>
  );
}