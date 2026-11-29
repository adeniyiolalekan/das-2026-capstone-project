import { createSystemClock } from '../lib/clock.js';

export function createSeatService({ repository, clock = createSystemClock(), offerTtlMs = 15 * 60 * 1000 }) {
  async function offerNextOnWaitlist(tierId) {
    const entries = await repository.listWaitlistForTier(tierId);
    const next = entries.find((entry) => entry.status === 'waiting');
    if (!next) return null;

    const qty = next.quantity || 1;
    if (!(await repository.reserveSeats(tierId, qty))) {
      return null;
    }

    const now = clock.now();
    const offered = await repository.updateWaitlistEntry({
      ...next,
      status: 'offered',
      offeredAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + offerTtlMs).toISOString(),
    });
    return offered;
  }

  async function releaseAndOffer(tierId, quantity) {
    await repository.releaseSeats(tierId, quantity);
    return offerNextOnWaitlist(tierId);
  }

  return {
    offerNextOnWaitlist,
    releaseAndOffer,
  };
}
