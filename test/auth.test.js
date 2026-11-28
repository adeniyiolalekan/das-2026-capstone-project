import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTicketingServer } from '../src/server.js';
import { signToken } from '../src/lib/token.js';

describe('Auth & Authorization (Build 7)', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    if (server) await new Promise((r) => server.close(r));
    server = createTicketingServer();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  async function api(method, path, { token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }

  it('signs up, never returns passwordHash, and rejects duplicate emails', async () => {
    const first = await api('POST', '/api/auth/signup', {
      body: { email: 'ada@example.com', password: 'password123', role: 'attendee' },
    });
    assert.equal(first.status, 201);
    assert.ok(first.body.token);
    assert.equal(first.body.user.passwordHash, undefined);

    const dup = await api('POST', '/api/auth/signup', {
      body: { email: 'ada@example.com', password: 'password123' },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'EMAIL_TAKEN');
  });

  it('returns the same INVALID_CREDENTIALS error for unknown email and wrong password', async () => {
    await api('POST', '/api/auth/signup', {
      body: { email: 'user@example.com', password: 'password123' },
    });
    const wrongPass = await api('POST', '/api/auth/login', {
      body: { email: 'user@example.com', password: 'wrongpassword' },
    });
    const unknownEmail = await api('POST', '/api/auth/login', {
      body: { email: 'nobody@example.com', password: 'password123' },
    });
    assert.equal(wrongPass.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(wrongPass.body, unknownEmail.body);
    assert.equal(wrongPass.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects bad and expired tokens with UNAUTHENTICATED', async () => {
    const bad = await api('GET', '/api/auth/me', { token: 'not.a.validtoken' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'UNAUTHENTICATED');

    const expired = signToken({ sub: 'u1', email: 'a@b.com', role: 'attendee' }, { expiresInSeconds: -10 });
    const expRes = await api('GET', '/api/auth/me', { token: expired });
    assert.equal(expRes.status, 401);
    assert.equal(expRes.body.error.code, 'UNAUTHENTICATED');
  });

  it('enforces organizer roles and keeps bookings private per attendee', async () => {
    const org = await api('POST', '/api/auth/signup', {
      body: { email: 'org@example.com', password: 'password123', role: 'organizer' },
    });
    const ada = await api('POST', '/api/auth/signup', {
      body: { email: 'ada2@example.com', password: 'password123', role: 'attendee' },
    });
    const bayo = await api('POST', '/api/auth/signup', {
      body: { email: 'bayo@example.com', password: 'password123', role: 'attendee' },
    });

    const forbiddenCreate = await api('POST', '/api/events', {
      token: ada.body.token,
      body: { title: 'Hack', city: 'Lagos', startsAt: '2026-12-05T17:00:00Z' },
    });
    assert.equal(forbiddenCreate.status, 403);
    assert.equal(forbiddenCreate.body.error.code, 'FORBIDDEN');

    const ev = await api('POST', '/api/events', {
      token: org.body.token,
      body: { title: 'Summit', city: 'Lagos', startsAt: '2026-12-05T17:00:00Z' },
    });
    const tier = await api('POST', `/api/events/${ev.body.id}/tiers`, {
      token: org.body.token,
      body: { name: 'VIP', priceCents: 100000, capacity: 10 },
    });
    await api('POST', `/api/events/${ev.body.id}/publish`, { token: org.body.token });

    const booking = await api('POST', '/api/bookings', {
      token: ada.body.token,
      body: { tierId: tier.body.id, quantity: 1 },
    });
    assert.equal(booking.status, 201);

    const bayoRead = await api('GET', `/api/bookings/${booking.body.reference}`, { token: bayo.body.token });
    assert.equal(bayoRead.status, 404);
    assert.equal(bayoRead.body.error.code, 'NOT_FOUND');
  });
});
