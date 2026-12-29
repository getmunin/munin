import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { ImapFlowFetcher } from './email-adapter.ts';

const MESSAGE = 'Subject: hi\r\n\r\nhello';

describe('ImapFlowFetcher time limits', () => {
  let server: Server | null = null;
  const sockets: Socket[] = [];

  beforeEach(() => {
    process.env.MUNIN_SSRF_ALLOW_PRIVATE = 'true';
  });

  afterEach(() => {
    delete process.env.MUNIN_SSRF_ALLOW_PRIVATE;
    for (const sock of sockets.splice(0)) sock.destroy();
    server?.close();
    server = null;
  });

  async function start(sendBodies: (sock: Socket, tag: string) => void): Promise<number> {
    server = createServer((sock) => {
      sockets.push(sock);
      sock.on('error', () => undefined);
      sock.write('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] ready\r\n');
      let pending = '';
      sock.on('data', (data) => {
        pending += data.toString('latin1');
        for (let end = pending.indexOf('\r\n'); end >= 0; end = pending.indexOf('\r\n')) {
          const [tag = '', verb = '', ...rest] = pending.slice(0, end).split(' ');
          pending = pending.slice(end + 2);
          const args = rest.join(' ').toUpperCase();
          if (/^(SELECT|EXAMINE)$/i.test(verb)) {
            sock.write('* 3 EXISTS\r\n* OK [UIDVALIDITY 7] ok\r\n* OK [UIDNEXT 4] ok\r\n');
            sock.write(`${tag} OK [READ-WRITE] done\r\n`);
          } else if (/^UID$/i.test(verb) && args.includes('RFC822.SIZE')) {
            for (const n of [1, 2, 3]) {
              sock.write(`* ${n} FETCH (UID ${n} RFC822.SIZE ${MESSAGE.length})\r\n`);
            }
            sock.write(`${tag} OK done\r\n`);
          } else if (/^UID$/i.test(verb)) {
            sendBodies(sock, tag);
          } else {
            sock.write(`${tag} OK done\r\n`);
          }
        }
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    return (server.address() as AddressInfo).port;
  }

  const body = (n: number): string =>
    `* ${n} FETCH (UID ${n} BODY[] {${MESSAGE.length}}\r\n${MESSAGE})\r\n`;

  const options = (port: number) => ({
    host: '127.0.0.1',
    port,
    secure: false,
    username: 'support@acme.test',
    password: 'placeholder',
    mailbox: 'INBOX',
    sinceUid: 0,
    uidValidity: null,
    limit: 100,
  });

  it('returns the messages it has when the download budget runs out', async () => {
    const port = await start((sock) => {
      sock.write(body(1));
      setTimeout(() => sock.write(body(2)), 300);
    });
    const result = await new ImapFlowFetcher(5_000, 200).fetchSince(options(port));
    expect(result.messages.map((m) => m.uid)).toEqual([1, 2]);
  });

  it('gives up on a session that never finishes', async () => {
    const port = await start((sock) => {
      sock.write(`* 1 FETCH (UID 1 BODY[] {${MESSAGE.length}}\r\n`);
    });
    const started = Date.now();
    await expect(new ImapFlowFetcher(500, 200).fetchSince(options(port))).rejects.toThrow(
      'imap session did not finish',
    );
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});
