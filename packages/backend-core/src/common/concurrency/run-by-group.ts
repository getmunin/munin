export interface RunByGroupOptions<T> {
  groupOf: (item: T) => string;
  concurrency: number;
  groupBudgetMs: number;
}

export async function runByGroup<T>(
  items: readonly T[],
  opts: RunByGroupOptions<T>,
  task: (item: T) => Promise<void>,
): Promise<{ started: number }> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = opts.groupOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  const waiting = [...groups.values()];
  const errors: unknown[] = [];
  let started = 0;

  const drainGroup = async (group: readonly T[]): Promise<void> => {
    const stopAt = Date.now() + opts.groupBudgetMs;
    for (const [index, item] of group.entries()) {
      if (index > 0 && Date.now() >= stopAt) return;
      started += 1;
      await task(item);
    }
  };
  const worker = async (): Promise<void> => {
    for (let group = waiting.shift(); group; group = waiting.shift()) {
      try {
        await drainGroup(group);
      } catch (err) {
        errors.push(err);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(opts.concurrency, waiting.length) }, () => worker()),
  );
  if (errors.length > 0) throw errors[0];
  return { started };
}

export async function withDeadline<T>(
  work: Promise<T>,
  ms: number,
  what: string,
  onExpired: () => void = () => undefined,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} did not finish within ${Math.round(ms / 1000)} s`));
      onExpired();
    }, ms);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}
