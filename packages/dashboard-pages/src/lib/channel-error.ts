export type ChannelErrorCause =
  | { kind: 'hostNotFound'; host: string }
  | { kind: 'refused' }
  | { kind: 'timeout' }
  | { kind: 'auth' }
  | { kind: 'tls' };

const HOST_NOT_FOUND = /(?:ENOTFOUND|EAI_AGAIN)\s+([\w.-]+)/;

export function describeChannelError(detail: string | null | undefined): ChannelErrorCause | null {
  if (!detail) return null;
  const host = HOST_NOT_FOUND.exec(detail);
  if (host) return { kind: 'hostNotFound', host: host[1]! };
  if (/ECONNREFUSED/.test(detail)) return { kind: 'refused' };
  if (/ETIMEDOUT|ESOCKETTIMEDOUT|timed? ?out/i.test(detail)) return { kind: 'timeout' };
  if (/\b535\b|AUTHENTICATIONFAILED|invalid (?:login|credentials)|authentication failed|auth(?:entication)? (?:error|unsuccessful)/i.test(detail)) {
    return { kind: 'auth' };
  }
  if (/certificate|CERT_|self[- ]signed|SSL routines|TLS/i.test(detail)) return { kind: 'tls' };
  return null;
}
