export function createSystemClock() {
  return {
    now() {
      return new Date();
    },
  };
}

export function createManualClock(initialIso = '2026-11-28T12:00:00Z') {
  let currentMs = new Date(initialIso).getTime();
  return {
    now() {
      return new Date(currentMs);
    },
    advanceMs(ms) {
      currentMs += ms;
      return new Date(currentMs);
    },
    set(iso) {
      currentMs = new Date(iso).getTime();
      return new Date(currentMs);
    },
  };
}
