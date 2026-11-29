import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const DEFAULT_SECRET = process.env.JWT_SECRET || 'dev-eventicket-secret-change-in-prod';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signToken(payload, { secret = DEFAULT_SECRET, expiresInSeconds = DEFAULT_TTL_SECONDS } = {}) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claims = { ...payload, iat: now, exp: now + expiresInSeconds };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = base64UrlEncode(createHmac('sha256', secret).update(signingInput).digest());

  return `${signingInput}.${signature}`;
}

export function verifyToken(token, { secret = DEFAULT_SECRET } = {}) {
  if (typeof token !== 'string') {
    throw new DomainError('UNAUTHENTICATED', 'Missing or invalid token');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new DomainError('UNAUTHENTICATED', 'Malformed token');
  }

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader));
    payload = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    throw new DomainError('UNAUTHENTICATED', 'Invalid token encoding');
  }

  if (!header || header.alg !== 'HS256') {
    throw new DomainError('UNAUTHENTICATED', 'Unsupported token algorithm');
  }

  const expectedSig = base64UrlEncode(
    createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest(),
  );
  const sigBuf = Buffer.from(encodedSig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid token signature');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    throw new DomainError('UNAUTHENTICATED', 'Token has expired');
  }

  return payload;
}
