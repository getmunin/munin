import { parentPort } from 'node:worker_threads';
import { extractPage } from './page-extract.ts';

const port = parentPort;
if (!port) throw new Error('extract-worker must run as a worker thread');

port.on('message', (job: { html: string; url: string }) => {
  extractPage(job.html, job.url).then(
    (page) => port.postMessage({ page }),
    (err: unknown) => port.postMessage({ error: err instanceof Error ? err.message : String(err) }),
  );
});
