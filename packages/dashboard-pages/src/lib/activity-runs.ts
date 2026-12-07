export interface ActivityRunInput {
  type: string;
  actorId: string | null;
}

export interface ActivityRun<T extends ActivityRunInput> {
  item: T;
  count: number;
}

export function groupActivityRuns<T extends ActivityRunInput>(items: readonly T[]): ActivityRun<T>[] {
  const runs: ActivityRun<T>[] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && last.item.type === item.type && last.item.actorId === item.actorId) {
      last.count += 1;
    } else {
      runs.push({ item, count: 1 });
    }
  }
  return runs;
}
