import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateRefund({ amountCents, startsAt, now = new Date() }) {
  const startMs = new Date(startsAt).getTime();
  const nowMs = new Date(now).getTime();
  const diffMs = startMs - nowMs;

  if (diffMs <= 0) {
    throw new DomainError('EVENT_STARTED', 'Cannot cancel or refund after the event has started');
  }

  let percent = 0;
  if (diffMs >= 7 * DAY_MS) {
    percent = 100;
  } else if (diffMs >= 2 * DAY_MS) {
    percent = 50;
  }

  return {
    percent,
    refundCents: Math.floor((Number(amountCents) * percent) / 100),
  };
}
