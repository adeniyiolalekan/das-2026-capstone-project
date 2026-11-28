import { mockEvents } from "./mockData.js";

const eventsStore = structuredClone(mockEvents);
const bookingsStore = new Map();

export async function listEvents({ search = "", city = "", maxPriceCents = null, sort = "startsAt" } = {}) {
  const q = search.trim().toLowerCase();

  let results = eventsStore
    .filter((ev) => ev.status === "published")
    .map((ev) => {
      const prices = ev.tiers.map((t) => t.priceCents);
      const minPriceCents = prices.length ? Math.min(...prices) : 0;
      const seatsLeft = ev.tiers.reduce((sum, t) => sum + t.seatsLeft, 0);
      return { ...ev, minPriceCents, seatsLeft, tierCount: ev.tiers.length };
    });

  if (q) {
    results = results.filter(
      (ev) => ev.title.toLowerCase().includes(q) || ev.venue.toLowerCase().includes(q)
    );
  }

  if (city) {
    results = results.filter((ev) => ev.city.toLowerCase() === city.toLowerCase());
  }

  if (maxPriceCents != null && maxPriceCents !== "") {
    results = results.filter((ev) => ev.minPriceCents <= Number(maxPriceCents));
  }

  results.sort((a, b) => {
    if (sort === "price") return a.minPriceCents - b.minPriceCents;
    if (sort === "title") return a.title.localeCompare(b.title);
    return new Date(a.startsAt) - new Date(b.startsAt);
  });

  return results;
}

export async function getEvent(id) {
  const event = eventsStore.find((ev) => ev.id === id);
  if (!event) throw new Error("Event not found");
  return structuredClone(event);
}

export async function createBooking({ eventId, tierId, quantity }) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
    throw new Error("Quantity must be between 1 and 10.");
  }

  const event = eventsStore.find((ev) => ev.id === eventId);
  if (!event) throw new Error("Event not found.");

  const tier = event.tiers.find((t) => t.id === tierId);
  if (!tier) throw new Error("Ticket tier not found.");
  if (tier.seatsLeft < qty) throw new Error("Not enough seats left.");

  tier.sold += qty;
  tier.seatsLeft -= qty;

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const booking = {
    id: `bkg-${Date.now()}`,
    eventId: event.id,
    eventTitle: event.title,
    tierId: tier.id,
    tierName: tier.name,
    quantity: qty,
    totalCents: tier.priceCents * qty,
    status: "pending",
    expiresAt
  };

  bookingsStore.set(booking.id, booking);
  return structuredClone(booking);
}

export async function pay(bookingId, { cardNumber }) {
  const booking = bookingsStore.get(bookingId);
  if (!booking) throw new Error("Booking not found.");

  if (new Date(booking.expiresAt).getTime() <= Date.now()) {
    booking.status = "expired";
    throw new Error("Your seat hold expired. Please book again.");
  }

  const cleaned = String(cardNumber || "").replace(/\s+/g, "");
  if (cleaned.endsWith("0002") || cleaned.length < 12) {
    throw new Error("Card declined. Please check your card number and try again.");
  }

  booking.status = "confirmed";
  return structuredClone(booking);
}
