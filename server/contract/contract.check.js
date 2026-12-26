import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const API = process.env.API_URL ?? 'http://localhost:4000';
const WS = process.env.WS_URL ?? API.replace(/^http/, 'ws');
const JSON_HEADERS = { 'Content-Type': 'application/json' };

const call = async (method, path, body, token) => {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? JSON_HEADERS : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
};

const uniqueEmail = () =>
  `contract+${Date.now()}${Math.floor(Math.random() * 1e6)}@test.dev`;

const newFan = async () => {
  const response = await call('POST', '/api/auth/signup', {
    email: uniqueEmail(), password: 'password123', name: 'Contract Fan',
  });
  assert.ok(response.body.token, 'signup must return a token');
  return response.body.token;
};

const contiguous = (seqs) => seqs.every((seq, i) => i === 0 || seq === seqs[i - 1] + 1);

let fanToken;
let adminToken;

before(async () => {
  for (const key of ['ADMIN_EMAIL', 'ADMIN_PASSWORD', 'FAN_EMAIL', 'FAN_PASSWORD'])
    assert.ok(process.env[key], `${key} must be set in the test environment`);
  const login = async (email, password) =>
    (await call('POST', '/api/auth/login', { email, password })).body.token;
  fanToken = await login(process.env.FAN_EMAIL, process.env.FAN_PASSWORD);
  adminToken = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  assert.ok(fanToken && adminToken, 'configured fan and admin credentials must log in');
});

test('health and demo match endpoints', async () => {
  assert.deepEqual((await call('GET', '/api/health')).body, { status: 'ok' });
  const response = await call('GET', '/api/matches');
  const matches = Array.isArray(response.body) ? response.body : response.body.matches;
  assert.ok(matches.some((match) => match.id === 'demo'));
});

test('signup and login return a fan user and reject duplicates or bad credentials', async () => {
  const email = uniqueEmail();
  const signup = await call('POST', '/api/auth/signup', {
    email, password: 'password123', name: 'Contract Fan',
  });
  assert.ok(signup.status === 200 || signup.status === 201);
  assert.ok(signup.body.token && signup.body.user.email === email);
  assert.equal(signup.body.user.role, 'fan');
  assert.equal((await call('POST', '/api/auth/signup', {
    email, password: 'password123', name: 'Contract Fan',
  })).status, 409);
  assert.ok((await call('POST', '/api/auth/login', { email, password: 'password123' })).body.token);
  assert.equal((await call('POST', '/api/auth/login', {
    email, password: 'wrong-password',
  })).status, 401);
});

test('signup cannot assign the admin role', async () => {
  const response = await call('POST', '/api/auth/signup', {
    email: uniqueEmail(), password: 'password123', name: 'Contract Fan', role: 'admin',
  });
  assert.equal(response.body.user.role, 'fan');
});

test('ball tail and since replay return ordered balls', async () => {
  const tail = await call('GET', '/api/matches/demo/balls?tail=1');
  assert.equal(tail.status, 200);
  const since = Math.max(0, tail.body.balls[0].seq - 6);
  const response = await call('GET', `/api/matches/demo/balls?since=${since}`);
  const seqs = response.body.balls.map((ball) => ball.seq);
  assert.ok(seqs.length >= 6 && seqs[0] === since + 1 && contiguous(seqs));
  assert.ok(response.body.balls.every((ball) => ball.type === 'ball'));
});

test('WebSocket replays missed balls and continues in sequence', async () => {
  const tail = await call('GET', '/api/matches/demo/balls?tail=1');
  const since = Math.max(0, tail.body.balls[0].seq - 3);
  const seqs = await new Promise((resolve, reject) => {
    const socket = new WebSocket(`${WS}/ws?matchId=demo&since=${since}`);
    const received = [];
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error('Timed out waiting for balls'));
    }, 30_000);
    socket.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    socket.on('message', (data) => {
      const message = JSON.parse(data);
      if (message.type !== 'ball') return;
      received.push(message.seq);
      if (received.length >= 5) {
        clearTimeout(timeout);
        socket.close();
        resolve(received);
      }
    });
  });
  assert.equal(seqs[0], since + 1);
  assert.ok(contiguous(seqs));
});

test('predictions require auth, validate buckets, and lock duplicate or started overs', async () => {
  assert.equal((await call('POST', '/api/matches/demo/predictions', {
    innings: 1, over: 4, bucket: '0-5',
  })).status, 401);
  const token = await newFan();
  assert.equal((await call('POST', '/api/matches/demo/predictions', {
    innings: 1, over: 4, bucket: '7-9',
  }, token)).status, 400);

  const match = (await call('GET', '/api/matches/demo')).body;
  const latest = (await call('GET', '/api/matches/demo/balls?tail=1')).body.balls[0];
  const target = latest.over + 2 < match.overs
    ? { innings: latest.innings, over: latest.over + 2 }
    : latest.innings === 1 ? { innings: 2, over: 0 } : null;
  if (!target) return;
  assert.equal((await call('POST', '/api/matches/demo/predictions', {
    ...target, bucket: '6-10',
  }, token)).status, 201);
  assert.equal((await call('POST', '/api/matches/demo/predictions', {
    ...target, bucket: '0-5',
  }, token)).status, 409);
  assert.equal((await call('POST', '/api/matches/demo/predictions', {
    innings: latest.innings, over: latest.over, bucket: '0-5',
  }, token)).status, 409);
});

test('leaderboard and summary endpoints return arrays', async () => {
  const leaderboard = await call('GET', '/api/matches/demo/leaderboard');
  assert.equal(leaderboard.status, 200);
  assert.ok(Array.isArray(leaderboard.body.leaderboard ?? leaderboard.body));
  const summaries = await call('GET', '/api/matches/demo/summaries');
  assert.equal(summaries.status, 200);
  assert.ok(Array.isArray(summaries.body.summaries));
});

test('chat enforces auth, rate limit, and moderation', async () => {
  assert.equal((await call('POST', '/api/matches/demo/chat', { text: 'hi' })).status, 401);
  const token = await newFan();
  for (let i = 1; i <= 5; i++)
    assert.equal((await call('POST', '/api/matches/demo/chat', {
      text: `what a match ${i}`,
    }, token)).status, 201);
  assert.equal((await call('POST', '/api/matches/demo/chat', {
    text: 'sixth message',
  }, token)).status, 429);
  const other = await newFan();
  assert.equal((await call('POST', '/api/matches/demo/chat', {
    text: 'you absolute b1tch',
  }, other)).status, 422);
});

test('ask answers from match data and refuses unrelated questions', async () => {
  const answer = await call('POST', '/api/matches/demo/ask', {
    question: 'What is the score?',
  }, fanToken);
  assert.equal(answer.status, 200);
  assert.equal(typeof answer.body.answer, 'string');
  const refusal = await call('POST', '/api/matches/demo/ask', {
    question: 'Who won the 2011 World Cup?',
  }, fanToken);
  assert.match(refusal.body.answer, /can only answer|cannot verify|temporarily unavailable/i);
  assert.doesNotMatch(refusal.body.answer, /India|Sri Lanka|2011/);
});

test('simulate is admin-only', async () => {
  assert.equal((await call('POST', '/api/matches/demo/simulate', {})).status, 401);
  assert.equal((await call('POST', '/api/matches/demo/simulate', {}, fanToken)).status, 403);
  const response = await call('POST', '/api/matches/demo/simulate', { count: 1 }, adminToken);
  assert.equal(response.status, 200);
  assert.equal(response.body.balls.length, 1);
});
