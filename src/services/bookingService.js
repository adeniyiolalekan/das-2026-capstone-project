import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { newId, referenceCode } from '../domain/ids.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { requireQuantity, requireText, soldOutError } from '../domain/validation.js';
import { createSystemClock } from '../lib/clock.js';
import { signTicketToken } from '../lib/ticketToken.js';
import { requireActor } from './eventService.js';

export const HOLD_TTL_MS = 10 * 60 * 1000;

function attachQrToken(booking) {
  if (booking.status === "paid" || booking.status === "checked_in") {
    const iat = Math.floor(new Date(booking.paidAt || booking.createdAt).getTime() / 1000);
    return { ...booking, qrToken: signTicketToken({ reference: booking.reference, iat }) };
  }
  return booking;
}
function toPublicBooking(booking) {
  const { id, userId, chargeId, ...visible } = booking;
  return attachQrToken(visible);
}

export function createBookingService({
  repository,
  paymentGateway,
  seatService,
  clock = createSystemClock(),
  holdTtlMs = HOLD_TTL_MS,
}) {
  async function getOwnBooking(actorId, reference) {
    const booking = await repository.findBookingByReference(String(reference).toUpperCase());
    if (!booking || booking.userId !== actorId) {
      throw new DomainError('NOT_FOUND', 'Booking not found');
    }
    return booking;
  }

  async function uniqueReference() {
    let reference;
    do {
      reference = referenceCode();
    } while (await repository.findBookingByReference(reference));
    return reference;
  }

  async function releaseSeatsAndNotify(tierId, quantity) {
    if (seatService) {
      await seatService.releaseAndOffer(tierId, quantity);
    } else {
      await repository.releaseSeats(tierId, quantity);
    }
  }

  return {
    async book(actorId, input) {
      const userId = requireActor(actorId);
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const { tierId, quantity } = input;
      requireText(tierId, 'tierId');
      requireQuantity(quantity);

      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.findEvent(tier.eventId);
      if (!event || event.status !== 'published') {
        throw new DomainError('INVALID_STATE', 'This event is not open for booking');
      }

      if (!(await repository.reserveSeats(tierId, quantity))) {
        throw soldOutError((await repository.findTier(tierId)) ?? tier);
      }

      const now = clock.now();
      const booking = {
        id: newId(),
        reference: await uniqueReference(),
        userId,
        eventId: event.id,
        tierId,
        quantity,
        amountCents: tier.priceCents * quantity,
        status: 'pending',
        createdAt: now.toISOString(),
      };
      try {
        const saved = await repository.insertBooking(booking);
        return {
          ...toPublicBooking(saved),
          expiresAt: new Date(now.getTime() + holdTtlMs).toISOString(),
        };
      } catch (error) {
        await repository.releaseSeats(tierId, quantity);
        throw error;
      }
    },

    // The caller's own bookings, newest first, each with enough about the event
    // and tier to show a ticket without another request.
    async listMine(actorId) {
      const bookings = await repository.listBookingsForUser(requireActor(actorId));
      return Promise.all(
        bookings.map(async (booking) => {
          const [event, tier] = await Promise.all([
            repository.findEvent(booking.eventId),
            repository.findTier(booking.tierId),
          ]);
          return {
            ...toPublicBooking(booking),
            event: event && { title: event.title, city: event.city, venue: event.venue, startsAt: event.startsAt },
            tierName: tier?.name,
          };
        }),
      );
    },

    async getBooking(actorId, reference) {
      const booking = await getOwnBooking(requireActor(actorId), reference);
      const event = await repository.findEvent(booking.eventId);
      const refundPreview =
        booking.status === 'paid' && event
          ? calculateRefund({ amountCents: booking.amountCents, startsAt: event.startsAt, now: clock.now() })
          : undefined;
      return { ...toPublicBooking(booking), refundPreview };
    },

    async listUserBookings(actorId) {
      const userId = requireActor(actorId);
      const list = await repository.listBookingsForUser(userId);
      return Promise.all(
        list.map(async (booking) => {
          const event = await repository.findEvent(booking.eventId);
          const tier = await repository.findTier(booking.tierId);
          let refundPreview;
          if (booking.status === 'paid' && event) {
            try {
              refundPreview = calculateRefund({
                amountCents: booking.amountCents,
                startsAt: event.startsAt,
                now: clock.now(),
              });
            } catch {
              refundPreview = { percent: 0, refundCents: 0, started: true };
            }
          }
          return {
            ...toPublicBooking(booking),
            eventTitle: event?.title ?? 'Event',
            tierName: tier?.name ?? 'Ticket',
            startsAt: event?.startsAt,
            refundPreview,
          };
        }),
      );
    },

    async pay(actorId, reference, input) {
      const booking = await getOwnBooking(requireActor(actorId), reference);
      assertTransition(booking.status, 'paid');

      const now = clock.now();
      if (now.getTime() - new Date(booking.createdAt).getTime() >= holdTtlMs) {
        const expired = await repository.transitionBookingStatus(booking.reference, 'pending', {
          status: 'cancelled',
          cancelledAt: now.toISOString(),
        });
        if (expired) await releaseSeatsAndNotify(booking.tierId, booking.quantity);
        throw new DomainError('BOOKING_EXPIRED', 'Your seat hold expired before payment');
      }

      const paymentToken = requireText(input?.paymentToken, 'paymentToken');
      const charge = await paymentGateway.charge({
        amountCents: booking.amountCents,
        paymentToken,
        idempotencyKey: booking.reference,
      });
      if (charge.status !== 'succeeded') {
        throw new DomainError('PAYMENT_DECLINED', 'The card was declined. Try another card.');
      }

      const paid = { ...booking, status: 'paid', chargeId: charge.chargeId, paidAt: now.toISOString() };
      return toPublicBooking(await repository.updateBooking(paid));
    },

    async cancel(actorId, reference) {
      const booking = await getOwnBooking(requireActor(actorId), reference);
      const now = clock.now();

      if (booking.status === 'pending') {
        assertTransition(booking.status, 'cancelled');
        const updated = await repository.transitionBookingStatus(booking.reference, 'pending', {
          status: 'cancelled',
          cancelledAt: now.toISOString(),
        });
        if (!updated) throw new DomainError('INVALID_TRANSITION', 'Booking is no longer pending');
        await releaseSeatsAndNotify(booking.tierId, booking.quantity);
        return toPublicBooking(updated);
      }

      if (booking.status === 'paid') {
        const event = await repository.findEvent(booking.eventId);
        const { refundCents } = calculateRefund({
          amountCents: booking.amountCents,
          startsAt: event.startsAt,
          now,
        });
        const nextStatus = refundCents > 0 ? 'refunded' : 'cancelled';
        assertTransition(booking.status, nextStatus);

        const updated = await repository.transitionBookingStatus(booking.reference, 'paid', {
          status: nextStatus,
          refundCents,
          cancelledAt: now.toISOString(),
        });
        if (!updated) throw new DomainError('INVALID_TRANSITION', 'Booking was already cancelled or refunded');

        if (refundCents > 0 && paymentGateway.refund) {
          await paymentGateway.refund({
            chargeId: booking.chargeId,
            amountCents: refundCents,
            idempotencyKey: `refund_${booking.reference}`,
          });
        }
        await releaseSeatsAndNotify(booking.tierId, booking.quantity);
        return toPublicBooking(updated);
      }

      assertTransition(booking.status, 'cancelled');
    },
  };
}
