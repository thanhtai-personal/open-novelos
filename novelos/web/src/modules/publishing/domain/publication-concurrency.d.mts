export function runWithConcurrency<Item, Result>(
  items: readonly Item[],
  concurrency: number,
  worker: (item: Item, index: number) => Promise<Result>,
  onProgress?: (progress: {
    completed: number;
    total: number;
    item: Item;
    index: number;
  }) => void,
): Promise<{
  completed: number;
  firstResult: Result | null;
  lastResult: Result | null;
}>;
