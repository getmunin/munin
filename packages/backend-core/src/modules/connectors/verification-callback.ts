import { randomUUID } from 'node:crypto';
import { createLocalJWKSet, decodeJwt, jwtVerify, SignJWT } from 'jose';
import { readApiBaseUrl } from '@getmunin/core';

export const VERIFICATION_CALLBACK_PATH = '/v1/public/connectors/verification-finished';
export const VERIFICATION_CALLBACK_TTL_SECONDS = 48 * 60 * 60;

export interface VerificationCallback {
  id: string;
  orgId: string;
  conversationId: string;
  connectionId: string;
}

export function verificationCallbackUrl(): string {
  return `${readApiBaseUrl()}${VERIFICATION_CALLBACK_PATH}`;
}

export function signVerificationCallback(args: {
  orgId: string;
  conversationId: string;
  connectionId: string;
  kid: string;
  privateKey: Parameters<SignJWT['sign']>[0];
}): Promise<string> {
  return new SignJWT({
    org_id: args.orgId,
    conversation_id: args.conversationId,
    connection_id: args.connectionId,
  })
    .setProtectedHeader({ alg: 'ES256', kid: args.kid })
    .setIssuer(readApiBaseUrl())
    .setAudience(verificationCallbackUrl())
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + VERIFICATION_CALLBACK_TTL_SECONDS)
    .setJti(randomUUID())
    .sign(args.privateKey);
}

export async function readVerificationCallback(
  token: string,
  readKeys: (orgId: string) => Promise<{ keys: Record<string, unknown>[] }>,
): Promise<VerificationCallback | null> {
  try {
    const { org_id: claimedOrgId } = decodeJwt(token);
    if (typeof claimedOrgId !== 'string') return null;
    const jwks = await readKeys(claimedOrgId);
    const { payload } = await jwtVerify(token, createLocalJWKSet(jwks), {
      algorithms: ['ES256'],
      issuer: readApiBaseUrl(),
      audience: verificationCallbackUrl(),
      requiredClaims: ['exp', 'jti'],
    });
    const { jti, org_id: orgId, conversation_id: conversationId, connection_id: connectionId } = payload;
    if (
      typeof jti !== 'string' ||
      typeof orgId !== 'string' ||
      typeof conversationId !== 'string' ||
      typeof connectionId !== 'string'
    ) {
      return null;
    }
    return { id: jti, orgId, conversationId, connectionId };
  } catch {
    return null;
  }
}
