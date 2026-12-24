const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
const squeeze = (w) => w.replace(/(.)\1+/g, '$1');

const STEMS = ['fuck', 'fck', 'motherfuck', 'bitch', 'bastard', 'asshole', 'cunt', 'whore',
  'madarchod', 'behenchod', 'bhenchod', 'chutiya', 'bhosdi', 'gandu'].map(squeeze);
const EXACT = new Set(['shit', 'shits', 'shitty', 'shite', 'bullshit', 'slut', 'sluts',
  'retard', 'retarded', 'randi', 'harami', 'kys'].map(squeeze));

const PHRASES = /\b(kill|hang) (your|ur)?self\b|\bgo die\b|\b(i will|ill|i am going to|im going to) (kill|murder|rape) (you|u)\b/;

export function normalise(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[*_\-'’]/g, '')
    .replace(/[013457@$]/g, (c) => LEET[c]);
}

function mergeSpaced(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; ) {
    let j = i;
    while (j < tokens.length && tokens[j].length === 1) j++;
    if (j - i >= 3) { out.push(tokens.slice(i, j).join('')); i = j; }
    else { out.push(tokens[i]); i++; }
  }
  return out;
}

export function localCheck(text) {
  const norm = normalise(text);
  if (PHRASES.test(norm.replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')))
    return { blocked: true, reason: 'threat or harassment' };

  const tokens = mergeSpaced(norm.split(/[^a-z]+/).filter(Boolean)).map(squeeze);
  const bad = tokens.some((t) => EXACT.has(t) || STEMS.some((s) => t.startsWith(s)));
  return bad ? { blocked: true, reason: 'abusive language' } : { blocked: false };
}

export function parseVerdict(raw) {
  const m = /\{[\s\S]*?\}/.exec(String(raw ?? ''));
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]);
    return typeof v.abusive === 'boolean' ? v : null;
  } catch {
    return null;
  }
}
