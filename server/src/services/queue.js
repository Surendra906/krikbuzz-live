export function createQueue({ concurrency, maxQueue }) {
  if (!Number.isInteger(concurrency) || concurrency < 1 ||
      !Number.isInteger(maxQueue) || maxQueue < 0)
    throw new TypeError('concurrency must be positive and maxQueue non-negative integers');

  let active = 0;
  const waiting = [];

  function runNext() {
    while (active < concurrency && waiting.length) {
      const job = waiting.shift();
      active++;
      Promise.resolve()
        .then(job.work)
        .then(job.resolve, job.reject)
        .finally(() => {
          active--;
          runNext();
        });
    }
  }

  return {
    add(work) {
      if (typeof work !== 'function') return Promise.reject(new TypeError('work must be a function'));
      if (active >= concurrency && waiting.length >= maxQueue) {
        const error = new Error('Queue is full');
        error.code = 'QUEUE_FULL';
        return Promise.reject(error);
      }
      const result = new Promise((resolve, reject) => waiting.push({ work, resolve, reject }));
      runNext();
      return result;
    },
    get size() { return waiting.length; },
  };
}
