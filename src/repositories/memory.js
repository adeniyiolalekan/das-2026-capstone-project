import { DomainError } from '../domain/errors.js';

export function createMemoryRepository() {
  const users = new Map();
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const clone = (value) => (value ? structuredClone(value) : undefined);

  return {
    async insertUser(user) {
      if (user.email) {
        for (const existing of users.values()) {
          if (existing.email === user.email) {
            throw new DomainError('EMAIL_TAKEN', 'That email is already registered');
          }
        }
      }
      users.set(user.id, clone(user));
      return clone(user);
    },
    async findUserByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return clone(user);
      }
      return undefined;
    },
    async findUserById(id) {
      return clone(users.get(id));
    },

    async insertEvent(event) {
      events.set(event.id, clone(event));
      return clone(event);
    },
    async findEvent(id) {
      return clone(events.get(id));
    },
    async updateEvent(event) {
      events.set(event.id, clone(event));
      return clone(event);
    },
    async listEvents() {
      return [...events.values()].map(clone);
    },

    async insertTier(tier) {
      tiers.set(tier.id, clone(tier));
      return clone(tier);
    },
    async findTier(id) {
      return clone(tiers.get(id));
    },
    async updateTier(tier) {
      tiers.set(tier.id, clone(tier));
      return clone(tier);
    },
    async listTiersForEvent(eventId) {
      return [...tiers.values()].filter((t) => t.eventId === eventId).map(clone);
    },

    async reserveSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold + quantity > tier.capacity) return false;
      tier.sold += quantity;
      return true;
    },
    async releaseSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold < quantity) return false;
      tier.sold -= quantity;
      return true;
    },

    async insertBooking(booking) {
      bookings.set(booking.reference, clone(booking));
      return clone(booking);
    },
    async findBookingByReference(reference) {
      return clone(bookings.get(reference));
    },
    async listBookingsForUser(userId) {
      return [...bookings.values()].filter((b) => b.userId === userId).map(clone);
    },
    async updateBooking(booking) {
      bookings.set(booking.reference, clone(booking));
      return clone(booking);
    },

    close() {},
  };
}
