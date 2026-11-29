import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

function resolveTicketSecret(explicitSecret) {
  if (explicitSecret) return explicitSecret;
  if (process.env.TICKET_SECRET) return process.env.TICKET_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('TICKET_SECRET environment variable is required in production');
  }
  return 'local-dev-ticket-secret-only';
}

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

// Payload holds ONLY booking reference and issued-at time (never PII like name or email).
export function signTicketToken({ reference, iat = Math.floor(Date.now() / 1000) }, { secret } = {}) {
  const signingSecret = resolveTicketSecret(secret);
  const payload = { ref: String(reference).toUpperCase(), iat };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(createHmac('sha256', signingSecret).update(encodedPayload).digest());
  return `${encodedPayload}.${signature}`;
}

export function verifyTicketToken(token, { secret } = {}) {
  const signingSecret = resolveTicketSecret(secret);
  if (typeof token !== 'string') {
    throw new DomainError('INVALID_TICKET', 'Ticket code is invalid');
  }
  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    throw new DomainError('INVALID_TICKET', 'Ticket code is malformed');
  }
  const [encodedPayload, encodedSig] = parts;
  const expectedSig = base64UrlEncode(createHmac('sha256', signingSecret).update(encodedPayload).digest());
  const sigBuf = Buffer.from(encodedSig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new DomainError('INVALID_TICKET', 'Ticket signature is invalid');
  }
  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    throw new DomainError('INVALID_TICKET', 'Ticket payload is invalid');
  }
  if (!payload || typeof payload.ref !== 'string' || typeof payload.iat !== 'number') {
    throw new DomainError('INVALID_TICKET', 'Ticket payload is incomplete');
  }
  return { reference: payload.ref, iat: payload.iat };
}
