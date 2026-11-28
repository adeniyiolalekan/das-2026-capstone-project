import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { createManualClock } from '../src/lib/clock.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createTicketingServer } from '../src/server.js';

describe('Build 8: Refund Policy, Waitlist, and Hold Expiry', () => {
  const STARTS_AT = '2026-12-10T12:00:00Z';
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;

  it('calculates exact refund policy boundaries', () => {
    const startMs = new Date(STARTS_AT).getTime();
    assert.deepEqual(calculateRefund({ amountCents: 10000, startsAt: STARTS_AT, now: new Date(startMs - 7 * DAY) }), { percent: 100, refundCents: 10000 });
    assert.deepEqual(calculateRefund({ amountCents: 10000, startsAt: STARTS_AT, now: new Date(startMs - (6 * DAY + 23 * HOUR)) }), { percent: 50, refundCents: 5000 });
    assert.deepEqual(calculateRefund({ amountCents: 10000, startsAt: STARTS_AT, now: new Date(startMs - 2 * DAY) }), { percent: 50, refundCents: 5000 });
    assert.deepEqual(calculateRefund({ amountCents: 10000, startsAt: STARTS_AT, now: new Date(startMs - (1 * DAY + 23 * HOUR)) }), { percent: 0, refundCents: 0 });
    assert.throws(() => calculateRefund({ amountCents: 10000, startsAt: STARTS_AT, now: new Date(startMs) }), { code: 'EVENT_STARTED' });
  });

  let server, baseUrl, clock, gateway;
  beforeEach(async () => {
    if (server) await new Promise((r) => server.close(r));
    clock = createManualClock('2026-12-01T12:00:00Z');
    gateway = createMockPaymentGateway();
    server = createTicketingServer({ paymentGateway: gateway, clock, holdTtlMs: 10 * 60 * 1000, offerTtlMs: 15 * 60 * 1000 });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { if (server) await new Promise((r) => server.close(r)); });

  async function api(method, path, { token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  }
  const signup = async (email, role = 'attendee') => (await api('POST', '/api/auth/signup', { body: { email, password: 'password123', role } })).body.token;

  it('refunds once on paid cancel, rejects cancelling twice, and offers freed seat to waitlist in FIFO order', async () => {
    const org = await signup('org@test.com', 'organizer');
    const [a, b, c] = await Promise.all([signup('a@test.com'), signup('b@test.com'), signup('c@test.com')]);
    const ev = (await api('POST', '/api/events', { token: org, body: { title: 'Conf', city: 'Lagos', startsAt: STARTS_AT } })).body;
    const tier = (await api('POST', `/api/events/${ev.id}/tiers`, { token: org, body: { name: 'VIP', priceCents: 10000, capacity: 1 } })).body;
    await api('POST', `/api/events/${ev.id}/publish`, { token: org });

    assert.equal((await api('POST', '/api/waitlist', { token: b, body: { tierId: tier.id } })).body.error.code, 'NOT_SOLD_OUT');
    const booking = (await api('POST', '/api/bookings', { token: a, body: { tierId: tier.id, quantity: 1 } })).body;
    await api('POST', `/api/bookings/${booking.reference}/pay`, { token: a, body: { paymentToken: 'tok_success' } });

    assert.equal((await api('POST', '/api/waitlist', { token: b, body: { tierId: tier.id } })).status, 201);
    assert.equal((await api('POST', '/api/waitlist', { token: b, body: { tierId: tier.id } })).body.error.code, 'ALREADY_ON_WAITLIST');
    assert.equal((await api('POST', '/api/waitlist', { token: c, body: { tierId: tier.id } })).status, 201);

    const cancel1 = await api('POST', `/api/bookings/${booking.reference}/cancel`, { token: a });
    assert.equal(cancel1.status, 200);
    assert.equal(cancel1.body.refundCents, 10000);
    assert.equal(gateway.refundCount, 1);

    assert.equal((await api('POST', `/api/bookings/${booking.reference}/cancel`, { token: a })).status, 409);
    assert.equal(gateway.refundCount, 1);

    const bList = (await api('GET', '/api/waitlist', { token: b })).body.entries;
    assert.equal(bList[0].status, 'offered');

    clock.advanceMs(16 * 60 * 1000);
    await server.maintenanceJob.runOnce();

    assert.equal((await api('POST', `/api/waitlist/${bList[0].id}/accept`, { token: b })).body.error.code, 'OFFER_EXPIRED');
    const cList = (await api('GET', '/api/waitlist', { token: c })).body.entries;
    assert.equal(cList[0].status, 'offered');
    assert.equal((await api('POST', `/api/waitlist/${cList[0].id}/accept`, { token: c })).status, 200);
  });

  it('expires unpaid holds and rejects late payment with BOOKING_EXPIRED', async () => {
    const org = await signup('org2@test.com', 'organizer');
    const a = await signup('buyer@test.com');
    const ev = (await api('POST', '/api/events', { token: org, body: { title: 'Show', city: 'Abuja', startsAt: STARTS_AT } })).body;
    const tier = (await api('POST', `/api/events/${ev.id}/tiers`, { token: org, body: { name: 'Reg', priceCents: 5000, capacity: 2 } })).body;
    await api('POST', `/api/events/${ev.id}/publish`, { token: org });

    const booking = (await api('POST', '/api/bookings', { token: a, body: { tierId: tier.id, quantity: 2 } })).body;
    clock.advanceMs(11 * 60 * 1000);
    assert.equal((await api('POST', `/api/bookings/${booking.reference}/pay`, { token: a, body: { paymentToken: 'tok_success' } })).body.error.code, 'BOOKING_EXPIRED');
    assert.equal((await api('GET', `/api/events/${ev.id}`)).body.tiers[0].seatsLeft, 2);
  });
});
