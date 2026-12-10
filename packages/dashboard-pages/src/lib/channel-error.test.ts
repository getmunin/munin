import { describe, expect, it } from 'vitest';
import { describeChannelError } from './channel-error';

describe('describeChannelError', () => {
  it('names the host a DNS lookup could not find', () => {
    expect(describeChannelError('getaddrinfo ENOTFOUND smtp.acme.example.com')).toEqual({
      kind: 'hostNotFound',
      host: 'smtp.acme.example.com',
    });
  });

  it('recognises refused connections, timeouts, rejected logins and certificate failures', () => {
    expect(describeChannelError('connect ECONNREFUSED 127.0.0.1:993')).toEqual({ kind: 'refused' });
    expect(describeChannelError('Connection timed out')).toEqual({ kind: 'timeout' });
    expect(describeChannelError('535 5.7.8 Authentication failed')).toEqual({ kind: 'auth' });
    expect(describeChannelError('Invalid login: bad password')).toEqual({ kind: 'auth' });
    expect(describeChannelError('self-signed certificate in certificate chain')).toEqual({ kind: 'tls' });
  });

  it('leaves unknown errors to the raw detail', () => {
    expect(describeChannelError('Mailbox unavailable')).toBeNull();
    expect(describeChannelError(null)).toBeNull();
  });
});
