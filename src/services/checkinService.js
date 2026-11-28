import { DomainError } from '../domain/errors.js';
import { createSystemClock } from '../lib/clock.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService({ repository, clock = createSystemClock(), ticketOptions = {} }) {
  return {
    async checkIn({ token, eventId } = {}) {
      const { reference } = verifyTicketToken(token, ticketOptions);
      const existing = await repository.findBookingByReference(reference);
      if (!existing) {
        throw new DomainError('INVALID_TICKET', 'Ticket booking not found');
      }
      if (eventId && existing.eventId !== eventId) {
        throw new DomainError('WRONG_EVENT', 'This ticket is for a different event');
      }
      if (existing.status === 'checked_in') {
        throw new DomainError(
          'ALREADY_CHECKED_IN',
          `Ticket already scanned at ${existing.checkedInAt || 'an earlier time'}`,
          { checkedInAt: existing.checkedInAt },
        );
      }
      if (existing.status !== 'paid') {
        throw new DomainError('INVALID_TICKET', `Ticket cannot be used (status: ${existing.status})`);
      }

      // Single atomic compare-and-set transition: paid -> checked_in.
      // If two scanners submit at the exact same moment, only one updates the row.
      const checkedInAt = clock.now().toISOString();
      const updated = await repository.transitionBookingStatus(reference, 'paid', {
        status: 'checked_in',
        checkedInAt,
      });

      if (!updated) {
        const latest = await repository.findBookingByReference(reference);
        if (latest?.status === 'checked_in') {
          throw new DomainError(
            'ALREADY_CHECKED_IN',
            `Ticket already scanned at ${latest.checkedInAt || checkedInAt}`,
            { checkedInAt: latest.checkedInAt },
          );
        }
        throw new DomainError('INVALID_TICKET', 'Ticket is no longer valid for check-in');
      }

      const event = await repository.findEvent(updated.eventId);
      const tier = await repository.findTier(updated.tierId);
      return {
        reference: updated.reference,
        status: updated.status,
        quantity: updated.quantity,
        checkedInAt: updated.checkedInAt,
        eventTitle: event?.title ?? 'Event',
        tierName: tier?.name ?? 'Ticket',
      };
    },
  };
}
