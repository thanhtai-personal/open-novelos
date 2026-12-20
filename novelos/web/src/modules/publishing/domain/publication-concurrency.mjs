export async function runWithConcurrency(items, concurrency, worker, onProgress) {
  if (!Number.isInteger(concurrency) || concurrency <= 0) {
    throw new Error("concurrency must be a positive integer");
  }

  let cursor = 0;
  let completed = 0;
  let firstResult = null;
  let lastResult = null;

  async function runWorker() {
    while (true) {
      const index = cursor;
      if (index >= items.length) return;
      cursor += 1;
      const result = await worker(items[index], index);
      if (firstResult === null) firstResult = result;
      lastResult = result;
      completed += 1;
      onProgress?.({ completed, total: items.length, item: items[index], index });
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return { completed, firstResult, lastResult };
}
