import { Ball, toPublicBall } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { TEAMS } from '../data/teams.js';
import { bus } from './bus.js';
import { config } from '../config.js';

const OUTCOMES = [
  { w: 30, runs: 0 }, { w: 30, runs: 1 }, { w: 8, runs: 2 }, { w: 1, runs: 3 },
  { w: 10, runs: 4 }, { w: 5, runs: 6 }, { w: 5, wicket: true },
  { w: 6, extraType: 'wide' }, { w: 3, extraType: 'noball' },
];

function pickOutcome() {
  const total = OUTCOMES.reduce((s, o) => s + o.w, 0);
  let r = Math.random() * total;
  for (const o of OUTCOMES) {
    r -= o.w;
    if (r < 0) return o;
  }
  return OUTCOMES[0];
}

export function isInningsComplete({ innings, runs, wickets, over, overs, target }) {
  if (wickets >= 10 || over >= overs) return true;
  return innings === 2 && target !== null && runs >= target;
}

const newInnings = (no, batting, bowling, target = null) => ({
  no, batting, bowling, target,
  over: 0, legalInOver: 0, runs: 0, wickets: 0,
  striker: 0, nonStriker: 1, nextBatter: 2,
});

const sims = new Map();
export const getSimulator = (id) => sims.get(id) ?? null;

export async function startSimulator(matchId, { intervalMs = config.ballIntervalMs, overs = config.demoOvers } = {}) {
  const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
  const matchDoc = await Match.findById(matchId).lean();

  let seq = last?.seq ?? 0; // seq continues across restarts and across games
  let game = matchDoc?.game ?? last?.game ?? 0;
  let inn = null;
  let chain = Promise.resolve();
  let timer = null;

  await Match.updateOne(
    { _id: matchId },
    {
      $set: {
        name: `${TEAMS.A.name} vs ${TEAMS.B.name}`,
        teams: { A: { name: TEAMS.A.name }, B: { name: TEAMS.B.name } },
        overs,
      },
    },
    { upsert: true }
  );

  async function startGame() {
    game += 1;
    inn = newInnings(1, 'A', 'B');
    await Match.updateOne({ _id: matchId }, { $set: { game, innings: 1, target: null } });
  }

  async function syncSeqFromDb() {
    const latest = await Ball.findOne({ matchId }).sort({ seq: -1 }).select('seq game innings').lean();
    if (latest) {
      seq = Math.max(seq, latest.seq ?? seq);
      if (!game) game = latest.game ?? 1;
    }
  }

  async function deliver() {
    const o = pickOutcome();
    const legal = !o.extraType;
    const batting = TEAMS[inn.batting];
    const bowling = TEAMS[inn.bowling];

    let doc;
    try {
      doc = await Ball.create({
        matchId,
        seq: seq + 1,
        game,
        innings: inn.no,
        over: inn.over,
        ball: inn.legalInOver + (legal ? 1 : 0),
        batter: batting.players[inn.striker],
        bowler: bowling.players[6 + (inn.over % 5)],
        runs: o.runs ?? 0,
        extras: o.extraType ? 1 : 0,
        extraType: o.extraType ?? null,
        wicket: !!o.wicket,
      });
    } catch (err) {
      if (err?.code === 11000) {
        await syncSeqFromDb();
        throw new Error(`Duplicate seq resynced to ${seq} for match ${matchId}`);
      }
      throw err;
    }

    seq += 1; // only after the DB write succeeded
    const ball = doc.toObject();

    // update innings state
    inn.runs += ball.runs + ball.extras;
    if (ball.wicket) { inn.wickets++; inn.striker = inn.nextBatter++; }
    if (legal) inn.legalInOver++;
    const swap = () => { [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker]; };
    if (ball.runs % 2 === 1) swap();
    if (inn.legalInOver === 6) { inn.over++; inn.legalInOver = 0; swap(); }

    bus.emit('ball', toPublicBall(ball)); // Day 2: the WebSocket hub listens here

    const done = isInningsComplete({
      innings: inn.no,
      runs: inn.runs,
      wickets: inn.wickets,
      over: inn.over,
      overs,
      target: inn.target,
    });

    if (done) {
      const base = { matchId, seq: ball.seq, game, innings: inn.no, runs: inn.runs, wickets: inn.wickets };
      if (inn.no === 1) {
        const target = inn.runs + 1;
        bus.emit('innings_end', { ...base, target });
        inn = newInnings(2, 'B', 'A', target);
        await Match.updateOne({ _id: matchId }, { $set: { innings: 2, target } });
      } else {
        let result;
        if (inn.runs >= inn.target) result = `${TEAMS.B.name} won by ${10 - inn.wickets} wickets`;
        else if (inn.runs === inn.target - 1) result = 'Match tied';
        else result = `${TEAMS.A.name} won by ${inn.target - 1 - inn.runs} runs`;
        await Match.updateOne({ _id: matchId }, { $set: { lastResult: result, target: null } });
        bus.emit('innings_end', { ...base, result });
        await startGame(); // no break: the demo loops forever
      }
    }
    return ball;
  }

  // All writers (timer + admin simulate) go through one queue, so seq can never race
  function step() {
    const p = chain.then(deliver);
    chain = p.catch(() => {});
    return p;
  }

  const tick = async () => {
    const t0 = Date.now();
    try { await step(); } catch (e) { console.error('[sim]', e.message); }
    timer = setTimeout(tick, Math.max(0, intervalMs - (Date.now() - t0)));
  };

  if (!last || game === 0) {
    await startGame();
  } else {
    const innNo = matchDoc?.innings ?? last.innings ?? 1;
    const target = innNo === 2 ? (matchDoc?.target ?? null) : null;
    inn = newInnings(innNo, innNo === 1 ? 'A' : 'B', innNo === 1 ? 'B' : 'A', target);
  }

  timer = setTimeout(tick, 0);

  const sim = { step, stop: () => clearTimeout(timer) };
  sims.set(matchId, sim);
  return sim;
}