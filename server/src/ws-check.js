import WebSocket from 'ws';

const WS = process.env.WS_URL ?? 'ws://localhost:4000';
const API = process.env.API_URL ?? 'http://localhost:4000';

function collect(since, count) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS}/ws?matchId=demo&since=${since}`);
    const seqs = [];
    const timer = setTimeout(() => { ws.close(); reject(new Error('timeout')); }, 60_000);
    ws.on('error', reject);
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.type !== 'ball') return;
      seqs.push(m.seq);
      if (seqs.length >= count) { clearTimeout(timer); ws.close(); resolve(seqs); }
    });
  });
}

const contiguous = (a) => a.every((s, i) => i === 0 || s === a[i - 1] + 1);

const { balls } = await (await fetch(`${API}/api/matches/demo/balls?tail=1`)).json();
const start = Math.max(0, balls[0].seq - 10);

const a = await collect(start, 15); // 10 replayed + live
console.log('first connection:', a[0], '→', a.at(-1), contiguous(a) ? 'contiguous' : 'GAP');

console.log('offline for 8s…');
await new Promise((r) => setTimeout(r, 8000));

const b = await collect(a.at(-1), 5); // reconnect with last seq
console.log('after reconnect: ', b[0], '→', b.at(-1), contiguous(b) ? 'contiguous' : 'GAP');

const ok = contiguous(a) && contiguous(b) && b[0] === a.at(-1) + 1;
console.log(ok ? 'PASS: no missed, duplicated or reordered balls' : 'FAIL');
process.exit(ok ? 0 : 1);