export default function SummaryCard({ summary }) {
  if (!summary) return null;
  return (
    <section className="card" aria-labelledby="sum-title">
      <h2 id="sum-title">Innings {summary.innings} summary</h2>
      <p className="sum-head">{summary.headline}</p>
      <ul className="sum-list">
        {summary.highlights.map((highlight, index) => <li key={index}>{highlight}</li>)}
      </ul>
      <p className="muted">
        {summary.result ?? (summary.target ? `Target: ${summary.target}` : '')}
        {summary.source === 'llm' ? ' · AI-written from match data' : ''}
      </p>
    </section>
  );
}
