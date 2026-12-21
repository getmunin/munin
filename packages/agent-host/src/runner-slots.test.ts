import { describe, expect, it } from 'vitest';
import { RunnerSlots } from './runner-slots.ts';

interface FakeRunner {
  name: string;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function setup() {
  const stopped: string[] = [];
  const slots = new RunnerSlots<FakeRunner>((_id, runner) => {
    stopped.push(runner.name);
    return Promise.resolve();
  });
  return { slots, stopped };
}

describe('RunnerSlots', () => {
  it('spawns one runner when overlapping reconciles ensure the same id while the first spawn is still pending', async () => {
    const { slots } = setup();
    const gate = deferred<void>();
    let spawns = 0;
    const spawn = async (): Promise<FakeRunner> => {
      spawns += 1;
      await gate.promise;
      return { name: `r${spawns}` };
    };

    const results = [
      slots.ensure('org_a', spawn),
      slots.ensure('org_a', spawn),
      slots.ensure('org_a', spawn),
      slots.ensure('org_a', spawn),
    ];
    gate.resolve();
    const settled = await Promise.all(results);

    expect(spawns).toBe(1);
    expect(settled.filter(Boolean)).toHaveLength(1);
    expect(slots.ids()).toEqual(['org_a']);
  });

  it('tears down the old runner before a respawn installs the new one', async () => {
    const { slots, stopped } = setup();
    await slots.ensure('org_a', () => Promise.resolve({ name: 'first' }));

    await slots.replace('org_a', () => Promise.resolve({ name: 'second' }));

    expect(stopped).toEqual(['first']);
    expect(slots.get('org_a')?.name).toBe('second');
  });

  it('never leaves two live runners when a reconcile lands inside a respawn', async () => {
    const { slots, stopped } = setup();
    await slots.ensure('org_a', () => Promise.resolve({ name: 'first' }));
    const gate = deferred<void>();

    const respawn = slots.replace('org_a', async () => {
      await gate.promise;
      return { name: 'respawned' };
    });
    const reconcile = slots.ensure('org_a', () => Promise.resolve({ name: 'reconciled' }));
    gate.resolve();
    await Promise.all([respawn, reconcile]);

    expect(slots.values().map((r) => r.name)).toEqual(['respawned']);
    expect(stopped).toEqual(['first']);
  });

  it('keeps the slot usable after a spawn throws', async () => {
    const { slots } = setup();

    await expect(
      slots.ensure('org_a', () => Promise.reject(new Error('db down'))),
    ).rejects.toThrow('db down');
    await slots.ensure('org_a', () => Promise.resolve({ name: 'retry' }));

    expect(slots.get('org_a')?.name).toBe('retry');
  });

  it('leaves the slot empty when the spawn declines to start a runner', async () => {
    const { slots } = setup();

    const result = await slots.ensure('org_a', () => Promise.resolve(null));

    expect(result).toBeNull();
    expect(slots.has('org_a')).toBe(false);
  });

  it('stops every runner on clear, including one still spawning', async () => {
    const { slots, stopped } = setup();
    await slots.ensure('org_a', () => Promise.resolve({ name: 'a' }));
    const gate = deferred<void>();
    const spawning = slots.ensure('org_b', async () => {
      await gate.promise;
      return { name: 'b' };
    });

    const cleared = slots.clear();
    gate.resolve();
    await Promise.all([spawning, cleared]);

    expect(stopped.sort()).toEqual(['a', 'b']);
    expect(slots.ids()).toEqual([]);
  });
});
