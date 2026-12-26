import WebSocket from 'ws';

const API = process.env.API_URL ?? 'http://localhost:4000';
const WS = process.env.WS_URL ?? API.replace(/^http/, 'ws');
const integerEnv = (name, fallback, min, max) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  return value;
};
const CLIENTS = integerEnv('CLIENTS', 50, 1, 500);
const SECONDS = integerEnv('SECONDS', 60, 1, 600);

const response = await fetch(`${API}/api/matches/demo/balls?tail=1`, {
  signal: AbortSignal.timeout(30_000),
});
if (!response.ok) throw new Error(`Ball tail request failed (${response.status})`);
const { balls } = await response.json();
if (!balls?.length) throw new Error('The demo match has no ball to use as a replay cursor');
const start = balls[0].seq;

const clients = Array.from({ length: CLIENTS }, () => ({
  ready: false, arrivals: new Map(), order: [], timestamps: new Map(), socket: null,
}));
let readyCount = 0;
let allReadyAt = null;

console.log(`Connecting ${CLIENTS} clients to ${WS} ...`);
await Promise.all(clients.map((client) => new Promise((resolve) => {
  const socket = new WebSocket(`${WS}/ws?matchId=demo&since=${start}`);
  client.socket = socket;
  const giveUp = setTimeout(resolve, 20_000);
  socket.on('error', (error) => {
    console.error('socket error:', error.message);
    clearTimeout(giveUp);
    resolve();
  });
  socket.on('message', (data) => {
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (message.type === 'ready' && !client.ready) {
      client.ready = true;
      if (++readyCount === CLIENTS) allReadyAt = Date.now();
      clearTimeout(giveUp);
      resolve();
    } else if (message.type === 'ball') {
      client.arrivals.set(message.seq, Date.now());
      client.order.push(message.seq);
      client.timestamps.set(message.seq, Date.parse(message.ts));
    }
  });
})));

if (readyCount < CLIENTS) {
  for (const client of clients) client.socket?.close();
  throw new Error(`Only ${readyCount}/${CLIENTS} clients became ready`);
}
console.log(`All ${CLIENTS} ready. Measuring for ${SECONDS}s ...`);
await new Promise((resolve) => setTimeout(resolve, SECONDS * 1000));
for (const client of clients) client.socket.close();

const seqs = [...clients[0].arrivals.keys()]
  .filter((seq) =>
    clients.every((client) => client.arrivals.has(seq)) &&
    Math.min(...clients.map((client) => client.arrivals.get(seq))) >= allReadyAt)
  .sort((a, b) => a - b);
if (!seqs.length) throw new Error('No live balls were measured during the test interval');

const firstSeq = seqs[0];
const lastSeq = seqs[seqs.length - 1];
let missing = 0;
let unordered = 0;
for (const client of clients) {
  for (let seq = firstSeq; seq <= lastSeq; seq++)
    if (!client.arrivals.has(seq)) missing++;
  for (let i = 1; i < client.order.length; i++)
    if (client.order[i] <= client.order[i - 1]) unordered++;
}

const percentile = (values, p) =>
  values.slice().sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))];
const spreads = seqs.map((seq) => {
  const times = clients.map((client) => client.arrivals.get(seq));
  return Math.max(...times) - Math.min(...times);
});
const latency = seqs.flatMap((seq) =>
  clients.map((client) => client.arrivals.get(seq) - client.timestamps.get(seq)));

console.log(`\nballs measured:       ${seqs.length} (seq ${firstSeq}..${lastSeq})`);
console.log(`missing deliveries:   ${missing}`);
console.log(`out-of-order msgs:    ${unordered}`);
console.log(`fan-out spread (ms):  p50=${percentile(spreads, 0.5)}  p95=${percentile(spreads, 0.95)}  max=${Math.max(...spreads)}`);
console.log(`server->client (ms):  p50=${percentile(latency, 0.5)}  p95=${percentile(latency, 0.95)}  max=${Math.max(...latency)}  (requires synchronized clocks)`);

const passed = missing === 0 && unordered === 0 && Math.max(...spreads) < 1000;
console.log(passed
  ? '\nPASS: every ball reached every client in order, within 1s'
  : '\nFAIL');
if (!passed) process.exitCode = 1;
