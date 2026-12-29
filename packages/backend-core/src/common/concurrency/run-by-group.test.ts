import { describe, expect, it, vi } from 'vitest';
import { runByGroup, withDeadline } from './run-by-group.ts';

interface Job {
  org: string;
  n: number;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const jobs = (org: string, count: number): Job[] =>
  Array.from({ length: count }, (_, n) => ({ org, n }));

describe('runByGroup', () => {
  it('finishes the other groups while one group is slow', async () => {
    const done: string[] = [];
    let release: (() => void) | undefined;
    const blocked = new Promise<void>((resolve) => (release = resolve));
    const run = runByGroup(
      [...jobs('slow', 2), ...jobs('a', 2), ...jobs('b', 2)],
      { groupOf: (j) => j.org, concurrency: 2, groupBudgetMs: 60_000 },
      async (job) => {
        if (job.org === 'slow') await blocked;
        done.push(`${job.org}${job.n}`);
      },
    );
    await vi.waitFor(() => expect(done).toEqual(['a0', 'a1', 'b0', 'b1']));
    release!();
    await run;
    expect(done).toHaveLength(6);
  });

  it('leaves the rest of a group for next time once its budget is spent, but always starts one', async () => {
    const seen: Job[] = [];
    const { started } = await runByGroup(
      [...jobs('slow', 5), ...jobs('fast', 3)],
      { groupOf: (j) => j.org, concurrency: 1, groupBudgetMs: 20 },
      async (job) => {
        seen.push(job);
        if (job.org === 'slow') await wait(40);
      },
    );
    expect(seen.filter((j) => j.org === 'slow')).toHaveLength(1);
    expect(seen.filter((j) => j.org === 'fast')).toHaveLength(3);
    expect(started).toBe(4);
  });

  it('runs every group before reporting an error from one of them', async () => {
    const seen: string[] = [];
    await expect(
      runByGroup(
        [...jobs('bad', 2), ...jobs('good', 2)],
        { groupOf: (j) => j.org, concurrency: 1, groupBudgetMs: 60_000 },
        (job) => {
          seen.push(`${job.org}${job.n}`);
          return job.org === 'bad' ? Promise.reject(new Error('boom')) : Promise.resolve();
        },
      ),
    ).rejects.toThrow('boom');
    expect(seen).toEqual(['bad0', 'good0', 'good1']);
  });
});

describe('withDeadline', () => {
  it('returns the result when the work finishes in time', async () => {
    await expect(withDeadline(Promise.resolve('ok'), 1_000, 'work')).resolves.toBe('ok');
  });

  it('rejects and cleans up when it does not', async () => {
    const cleanUp = vi.fn();
    await expect(
      withDeadline(new Promise(() => undefined), 10, 'work', cleanUp),
    ).rejects.toThrow('work did not finish within 0 s');
    expect(cleanUp).toHaveBeenCalledOnce();
  });
});
