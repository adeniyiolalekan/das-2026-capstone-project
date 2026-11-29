import { DomainError } from '../domain/errors.js';
import { newId, referenceCode } from '../domain/ids.js';
import { requireText } from '../domain/validation.js';
import { createSystemClock } from '../lib/clock.js';
import { requireActor } from './eventService.js';

export function createWaitlistService({ repository, seatService, clock = createSystemClock() }) {
  return {
    async join(actorId, input) {
      const userId = requireActor(actorId);
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const tierId = requireText(input.tierId, 'tierId');
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');

      if (tier.capacity - tier.sold > 0) {
        throw new DomainError('NOT_SOLD_OUT', 'Tickets are still available for this tier');
      }

      const existing = (await repository.listWaitlistForTier(tierId)).find(
        (w) => w.userId === userId && (w.status === 'waiting' || w.status === 'offered'),
      );
      if (existing) {
        throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on the waitlist for this tier');
      }

      return repository.insertWaitlistEntry({
        id: newId(),
        tierId,
        userId,
        quantity: 1,
        status: 'waiting',
        createdAt: clock.now().toISOString(),
      });
    },

    async listForUser(actorId) {
      const userId = requireActor(actorId);
      const entries = await repository.listWaitlistForUser(userId);
      return Promise.all(
        entries.map(async (entry) => {
          const tier = await repository.findTier(entry.tierId);
          const event = tier ? await repository.findEvent(tier.eventId) : null;
          return {
            ...entry,
            tierName: tier?.name ?? 'Ticket',
            priceCents: tier?.priceCents ?? 0,
            eventTitle: event?.title ?? 'Event',
            eventId: event?.id,
          };
        }),
      );
    },

    async acceptOffer(actorId, entryId) {
      const userId = requireActor(actorId);
      const entry = await repository.findWaitlistEntry(entryId);
      if (!entry || entry.userId !== userId) {
        throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
      }
      if (entry.status === 'expired') {
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }
      if (entry.status !== 'offered') {
        throw new DomainError('INVALID_STATE', 'This waitlist entry does not have an active offer');
      }

      const now = clock.now();
      if (new Date(entry.expiresAt).getTime() <= now.getTime()) {
        await repository.updateWaitlistEntry({ ...entry, status: 'expired' });
        await seatService.releaseAndOffer(entry.tierId, entry.quantity || 1);
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }

      const tier = await repository.findTier(entry.tierId);
      await repository.updateWaitlistEntry({ ...entry, status: 'accepted' });

      const booking = {
        id: newId(),
        reference: referenceCode(),
        userId,
        eventId: tier.eventId,
        tierId: tier.id,
        quantity: entry.quantity || 1,
        amountCents: tier.priceCents * (entry.quantity || 1),
        status: 'pending',
        createdAt: now.toISOString(),
      };
      const { id, userId: uid, chargeId, ...publicBooking } = await repository.insertBooking(booking);
      return publicBooking;
    },
  };
}
