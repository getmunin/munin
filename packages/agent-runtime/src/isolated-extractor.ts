import { Worker } from 'node:worker_threads';
import type { ExtractedPage } from './page-extract.ts';

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_WORKER_HEAP_MB = 256;

type WorkerReply = { page: ExtractedPage | null } | { error: string };

export interface IsolatedExtractor {
  extract: (html: string, url: string) => Promise<ExtractedPage | null>;
  close: () => Promise<void>;
}

export interface IsolatedExtractorOptions {
  timeoutMs?: number;
}

function workerUrl(): URL {
  const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'js';
  return new URL(`./extract-worker.${extension}`, import.meta.url);
}

export function createIsolatedExtractor(opts: IsolatedExtractorOptions = {}): IsolatedExtractor {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let worker: Worker | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const discard = async (): Promise<void> => {
    const current = worker;
    worker = null;
    await current?.terminate();
  };

  const run = async (html: string, url: string): Promise<ExtractedPage | null> => {
    worker ??= new Worker(workerUrl(), {
      resourceLimits: { maxOldGenerationSizeMb: MAX_WORKER_HEAP_MB },
    });
    const active = worker;
    let settle: (() => void) | undefined;
    try {
      const reply = await new Promise<WorkerReply>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`page could not be read within ${timeoutMs} ms`)),
          timeoutMs,
        );
        const onExit = (code: number): void =>
          reject(new Error(`page reader stopped with code ${code}`));
        active.once('message', resolve);
        active.once('error', reject);
        active.once('exit', onExit);
        settle = () => {
          clearTimeout(timer);
          active.off('message', resolve);
          active.off('exit', onExit);
          active.off('error', reject);
        };
        active.postMessage({ html, url });
      });
      if ('error' in reply) throw new Error(reply.error);
      return reply.page;
    } catch (err) {
      active.on('error', () => undefined);
      if (worker === active) await discard();
      throw err;
    } finally {
      settle?.();
    }
  };

  return {
    extract: (html, url) => {
      const job = queue.then(() => run(html, url));
      queue = job.catch(() => undefined);
      return job;
    },
    close: discard,
  };
}
