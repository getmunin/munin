export class RunnerSlots<R> {
  private readonly runners = new Map<string, R>();
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(private readonly teardown: (id: string, runner: R) => Promise<void>) {}

  get(id: string): R | undefined {
    return this.runners.get(id);
  }

  has(id: string): boolean {
    return this.runners.has(id);
  }

  ids(): string[] {
    return [...this.runners.keys()];
  }

  values(): R[] {
    return [...this.runners.values()];
  }

  ensure(id: string, spawn: () => Promise<R | null>): Promise<R | null> {
    return this.serialize(id, async () => {
      const existing = this.runners.get(id);
      if (existing) return null;
      const runner = await spawn();
      if (runner) this.runners.set(id, runner);
      return runner;
    });
  }

  replace(id: string, spawn: () => Promise<R | null>): Promise<R | null> {
    return this.serialize(id, async () => {
      await this.dropLocked(id);
      const runner = await spawn();
      if (runner) this.runners.set(id, runner);
      return runner;
    });
  }

  remove(id: string): Promise<boolean> {
    return this.serialize(id, () => this.dropLocked(id));
  }

  async clear(): Promise<void> {
    const ids = new Set([...this.runners.keys(), ...this.queues.keys()]);
    await Promise.all([...ids].map((id) => this.remove(id)));
  }

  private async dropLocked(id: string): Promise<boolean> {
    const existing = this.runners.get(id);
    if (!existing) return false;
    this.runners.delete(id);
    await this.teardown(id, existing);
    return true;
  }

  private serialize<T>(id: string, op: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(id) ?? Promise.resolve();
    const next = previous.then(op, op);
    const settled = next.then(
      () => undefined,
      () => undefined,
    );
    this.queues.set(id, settled);
    void settled.then(() => {
      if (this.queues.get(id) === settled) this.queues.delete(id);
    });
    return next;
  }
}
