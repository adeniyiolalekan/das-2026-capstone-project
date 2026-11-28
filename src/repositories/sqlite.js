import { openDatabase } from '../db/connection.js';
import { DomainError } from '../domain/errors.js';

function withoutNulls(record) {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null));
}

const toUser = (row) => row && withoutNulls({
  id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash, role: row.role, createdAt: row.created_at,
});
const toEvent = (row) => row && {
  id: row.id, organizerId: row.organizer_id, title: row.title, city: row.city, venue: row.venue, startsAt: row.starts_at, status: row.status,
};
const toTier = (row) => row && {
  id: row.id, eventId: row.event_id, name: row.name, priceCents: row.price_cents, capacity: row.capacity, sold: row.sold,
};
const toBooking = (row) => row && withoutNulls({
  id: row.id, reference: row.reference, userId: row.user_id, eventId: row.event_id, tierId: row.tier_id,
  quantity: row.quantity, amountCents: row.amount_cents, refundCents: row.refund_cents, status: row.status,
  chargeId: row.charge_id, createdAt: row.created_at, paidAt: row.paid_at, cancelledAt: row.cancelled_at, checkedInAt: row.checked_in_at,
});
const toWaitlist = (row) => row && withoutNulls({
  id: row.id, tierId: row.tier_id, userId: row.user_id, quantity: row.quantity, status: row.status,
  createdAt: row.created_at, offeredAt: row.offered_at, expiresAt: row.expires_at,
});

export function createSqliteRepository({ path, db = openDatabase(path) } = {}) {
  const sql = {
    ensureUser: db.prepare('INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)'),
    insertUser: db.prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    findUserByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    findUserById: db.prepare('SELECT * FROM users WHERE id = ?'),
    insertEvent: db.prepare('INSERT INTO events (id, organizer_id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    findEvent: db.prepare('SELECT * FROM events WHERE id = ?'),
    updateEvent: db.prepare('UPDATE events SET title = ?, city = ?, venue = ?, starts_at = ?, status = ? WHERE id = ?'),
    listEvents: db.prepare('SELECT * FROM events ORDER BY rowid'),
    insertTier: db.prepare('INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'),
    findTier: db.prepare('SELECT * FROM ticket_tiers WHERE id = ?'),
    updateTier: db.prepare('UPDATE ticket_tiers SET name = ?, price_cents = ?, capacity = ?, sold = ? WHERE id = ?'),
    listTiersForEvent: db.prepare('SELECT * FROM ticket_tiers WHERE event_id = ? ORDER BY rowid'),
    reserveSeats: db.prepare('UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'),
    releaseSeats: db.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?'),
    insertBooking: db.prepare('INSERT INTO bookings (id, reference, user_id, event_id, tier_id, quantity, amount_cents, refund_cents, status, charge_id, created_at, paid_at, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    findBookingByReference: db.prepare('SELECT * FROM bookings WHERE reference = ?'),
    listBookingsForUser: db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY rowid DESC'),
    listPendingBookings: db.prepare("SELECT * FROM bookings WHERE status = 'pending' ORDER BY rowid"),
    updateBooking: db.prepare('UPDATE bookings SET status = ?, refund_cents = ?, charge_id = ?, paid_at = ?, cancelled_at = ? WHERE reference = ?'),
    casBookingStatus: db.prepare('UPDATE bookings SET status = ?, refund_cents = ?, cancelled_at = ?, checked_in_at = COALESCE(?, checked_in_at) WHERE reference = ? AND status = ?'),
    insertWaitlist: db.prepare('INSERT INTO waitlist_entries (id, tier_id, user_id, quantity, status, created_at, offered_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    findWaitlist: db.prepare('SELECT * FROM waitlist_entries WHERE id = ?'),
    listWaitlistForTier: db.prepare('SELECT * FROM waitlist_entries WHERE tier_id = ? ORDER BY rowid'),
    listWaitlistForUser: db.prepare('SELECT * FROM waitlist_entries WHERE user_id = ? ORDER BY rowid DESC'),
    listExpiredOffers: db.prepare("SELECT * FROM waitlist_entries WHERE status = 'offered' AND expires_at <= ? ORDER BY rowid"),
    updateWaitlist: db.prepare('UPDATE waitlist_entries SET status = ?, offered_at = ?, expires_at = ? WHERE id = ?'),
  };
  const findBooking = (reference) => toBooking(sql.findBookingByReference.get(reference));

  return {
    async insertUser(user) {
      try {
        sql.insertUser.run(user.id, user.name ?? null, user.email, user.passwordHash, user.role ?? 'attendee', user.createdAt ?? new Date().toISOString());
      } catch (err) {
        if (String(err.message).includes('UNIQUE constraint failed: users.email')) throw new DomainError('EMAIL_TAKEN', 'That email is already registered');
        throw err;
      }
      return toUser(sql.findUserById.get(user.id));
    },
    async findUserByEmail(email) { return toUser(sql.findUserByEmail.get(email)); },
    async findUserById(id) { return toUser(sql.findUserById.get(id)); },
    async insertEvent(event) {
      sql.ensureUser.run(event.organizerId, 'organizer');
      sql.insertEvent.run(event.id, event.organizerId, event.title, event.city, event.venue, event.startsAt, event.status);
      return toEvent(sql.findEvent.get(event.id));
    },
    async findEvent(id) { return toEvent(sql.findEvent.get(id)); },
    async updateEvent(event) {
      sql.updateEvent.run(event.title, event.city, event.venue, event.startsAt, event.status, event.id);
      return toEvent(sql.findEvent.get(event.id));
    },
    async listEvents() { return sql.listEvents.all().map(toEvent); },
    async insertTier(tier) {
      sql.insertTier.run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
      return toTier(sql.findTier.get(tier.id));
    },
    async findTier(id) { return toTier(sql.findTier.get(id)); },
    async updateTier(tier) {
      sql.updateTier.run(tier.name, tier.priceCents, tier.capacity, tier.sold, tier.id);
      return toTier(sql.findTier.get(tier.id));
    },
    async listTiersForEvent(eventId) { return sql.listTiersForEvent.all(eventId).map(toTier); },
    async reserveSeats(tierId, quantity) { return sql.reserveSeats.run(quantity, tierId, quantity).changes === 1; },
    async releaseSeats(tierId, quantity) { return sql.releaseSeats.run(quantity, tierId, quantity).changes === 1; },
    async insertBooking(booking) {
      sql.ensureUser.run(booking.userId, 'attendee');
      sql.insertBooking.run(booking.id, booking.reference, booking.userId, booking.eventId, booking.tierId, booking.quantity, booking.amountCents, booking.refundCents ?? null, booking.status, booking.chargeId ?? null, booking.createdAt, booking.paidAt ?? null, booking.cancelledAt ?? null);
      return findBooking(booking.reference);
    },
    async findBookingByReference(reference) { return findBooking(reference); },
    async listBookingsForUser(userId) { return sql.listBookingsForUser.all(userId).map(toBooking); },
    async listPendingBookings() { return sql.listPendingBookings.all().map(toBooking); },
    async updateBooking(booking) {
      sql.updateBooking.run(booking.status, booking.refundCents ?? null, booking.chargeId ?? null, booking.paidAt ?? null, booking.cancelledAt ?? null, booking.reference);
      return findBooking(booking.reference);
    },
    async transitionBookingStatus(reference, expectedStatus, patch) {
      const res = sql.casBookingStatus.run(patch.status, patch.refundCents ?? null, patch.cancelledAt ?? null, patch.checkedInAt ?? null, reference, expectedStatus);
      return res.changes === 1 ? findBooking(reference) : undefined;
    },
    async insertWaitlistEntry(entry) {
      sql.ensureUser.run(entry.userId, 'attendee');
      sql.insertWaitlist.run(entry.id, entry.tierId, entry.userId, entry.quantity ?? 1, entry.status, entry.createdAt, entry.offeredAt ?? null, entry.expiresAt ?? null);
      return toWaitlist(sql.findWaitlist.get(entry.id));
    },
    async findWaitlistEntry(id) { return toWaitlist(sql.findWaitlist.get(id)); },
    async listWaitlistForTier(tierId) { return sql.listWaitlistForTier.all(tierId).map(toWaitlist); },
    async listWaitlistForUser(userId) { return sql.listWaitlistForUser.all(userId).map(toWaitlist); },
    async listExpiredOffers(nowIso) { return sql.listExpiredOffers.all(nowIso).map(toWaitlist); },
    async updateWaitlistEntry(entry) {
      sql.updateWaitlist.run(entry.status, entry.offeredAt ?? null, entry.expiresAt ?? null, entry.id);
      return toWaitlist(sql.findWaitlist.get(entry.id));
    },
    close() { db.close(); },
  };
}
