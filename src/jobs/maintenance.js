import { createSystemClock } from '../lib/clock.js';
import { HOLD_TTL_MS } from '../services/bookingService.js';

export function createMaintenanceJob({
  repository,
  seatService,
  clock = createSystemClock(),
  holdTtlMs = HOLD_TTL_MS,
}) {
  return {
    async runOnce() {
      const now = clock.now();
      const nowMs = now.getTime();
      const nowIso = now.toISOString();

      const pending = await repository.listPendingBookings();
      let expiredBookings = 0;
      for (const booking of pending) {
        if (nowMs - new Date(booking.createdAt).getTime() >= holdTtlMs) {
          const updated = await repository.transitionBookingStatus(booking.reference, 'pending', {
            status: 'cancelled',
            cancelledAt: nowIso,
          });
          if (updated) {
            expiredBookings += 1;
            await seatService.releaseAndOffer(booking.tierId, booking.quantity);
          }
        }
      }

      const expiredOffersList = await repository.listExpiredOffers(nowIso);
      let expiredOffers = 0;
      for (const offer of expiredOffersList) {
        await repository.updateWaitlistEntry({ ...offer, status: 'expired' });
        expiredOffers += 1;
        await seatService.releaseAndOffer(offer.tierId, offer.quantity || 1);
      }

      return { expiredBookings, expiredOffers };
    },
  };
}
