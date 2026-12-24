export function createLimiter({ max, windowMs }) {
  const hits = new Map();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, arr] of hits) if (!arr.length || now - arr[arr.length - 1] > windowMs) hits.delete(k);
  }, 60_000);
  sweep.unref();

  return {
    hit(key, now = Date.now()) {
      const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (arr.length >= max) {
        hits.set(key, arr);
        return { ok: false, retryAfterMs: windowMs - (now - arr[0]) };
      }
      arr.push(now);
      hits.set(key, arr);
      return { ok: true };
    },
  };
}
