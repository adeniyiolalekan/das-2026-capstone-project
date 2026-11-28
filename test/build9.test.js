import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { signTicketToken } from '../src/lib/ticketToken.js';
import { createTicketingServer } from '../src/server.js';

describe('Build 9: QR Check-in, Security Headers, and Rate Limiting', () => {
  let server, baseUrl;
  beforeEach(async () => {
    if (server) await new Promise((r) => server.close(r));
    server = createTicketingServer({ rateLimitOptions: { maxAttempts: 15, windowMs: 60_000 } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { if (server) await new Promise((r) => server.close(r)); });

  async function api(method, path, { token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, headers: res.headers, body: await res.json() };
  }
  const signup = async (email, role) => (await api('POST', '/api/auth/signup', { body: { email, password: 'password123', role } })).body.token;

  it('includes security headers and validates QR check-in (forged, wrong role, cancelled, duplicate, simultaneous)', async () => {
    const org = await signup('org@test.com', 'organizer');
    const buyer = await signup('buyer@test.com', 'attendee');
    const staff = await signup('staff@test.com', 'staff');

    const health = await api('GET', '/health');
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(health.headers.get('content-security-policy')?.includes("script-src 'self'"));

    const ev1 = (await api('POST', '/api/events', { token: org, body: { title: 'Concert', city: 'Lagos', startsAt: '2026-12-10T18:00:00Z' } })).body;
    const t1 = (await api('POST', `/api/events/${ev1.id}/tiers`, { token: org, body: { name: 'GA', priceCents: 5000, capacity: 5 } })).body;
    await api('POST', `/api/events/${ev1.id}/publish`, { token: org });

    const b1 = (await api('POST', '/api/bookings', { token: buyer, body: { tierId: t1.id, quantity: 1 } })).body;
    const paid1 = (await api('POST', `/api/bookings/${b1.reference}/pay`, { token: buyer, body: { paymentToken: 'tok_success' } })).body;
    assert.ok(paid1.qrToken);

    // Wrong role (attendee trying to scan) -> FORBIDDEN
    const wrongRole = await api('POST', '/api/checkin', { token: buyer, body: { token: paid1.qrToken } });
    assert.equal(wrongRole.status, 403);
    assert.equal(wrongRole.body.error.code, 'FORBIDDEN');

    // Forged token -> INVALID_TICKET
    const forged = await api('POST', '/api/checkin', { token: staff, body: { token: `${paid1.qrToken}tampered` } });
    assert.equal(forged.status, 400);
    assert.equal(forged.body.error.code, 'INVALID_TICKET');

    // Simultaneous scans -> exactly 1 admitted, 1 ALREADY_CHECKED_IN
    const [scanA, scanB] = await Promise.all([
      api('POST', '/api/checkin', { token: staff, body: { token: paid1.qrToken, eventId: ev1.id } }),
      api('POST', '/api/checkin', { token: staff, body: { token: paid1.qrToken, eventId: ev1.id } }),
    ]);
    const statuses = [scanA.status, scanB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // Cancelled/refunded booking's code is rejected
    const b2 = (await api('POST', '/api/bookings', { token: buyer, body: { tierId: t1.id, quantity: 1 } })).body;
    const paid2 = (await api('POST', `/api/bookings/${b2.reference}/pay`, { token: buyer, body: { paymentToken: 'tok_success' } })).body;
    await api('POST', `/api/bookings/${b2.reference}/cancel`, { token: buyer });
    const cancelledScan = await api('POST', '/api/checkin', { token: staff, body: { token: paid2.qrToken } });
    assert.equal(cancelledScan.status, 400);
    assert.equal(cancelledScan.body.error.code, 'INVALID_TICKET');

    // Token signed with wrong secret fails
    const badSecretTok = signTicketToken({ reference: b1.reference }, { secret: 'wrong-secret' });
    assert.equal((await api('POST', '/api/checkin', { token: staff, body: { token: badSecretTok } })).status, 400);
  });
});
