import { useState } from 'react';
import { api } from '../api.js';

const EXAMPLES = ['What is the current score?', 'Who is the top scorer?', 'What is the target?'];

export default function AskPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function ask(value = question) {
    const text = value.trim();
    if (!text || busy) return;
    setQuestion(text);
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const result = await api(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: { question: text },
      });
      setAnswer(result.answer);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask the match</h2>
      <div className="suggs" aria-label="Example questions">
        {EXAMPLES.map((example) => (
          <button className="sugg" key={example} type="button" disabled={busy}
            onClick={() => ask(example)}>{example}</button>
        ))}
      </div>
      <form className="chat-form" onSubmit={(event) => { event.preventDefault(); ask(); }}>
        <input aria-label="Ask about the match" value={question}
          onChange={(event) => setQuestion(event.target.value)} maxLength={500}
          placeholder="Ask about this match" autoComplete="off" />
        <button className="btn primary" disabled={busy || !question.trim()}>Ask</button>
      </form>
      {busy && <div className="skeleton ask-loading" aria-label="Finding an answer" aria-busy="true" />}
      {answer && <div className="answer" role="status"><strong>Answer</strong><p>{answer}</p></div>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
