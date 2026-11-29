import { getToken } from './session.js';

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.code = data?.error?.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const signup = (payload) => request('/api/auth/signup', { method: 'POST', body: payload });
export const login = (payload) => request('/api/auth/login', { method: 'POST', body: payload });
export const getMe = () => request('/api/auth/me');

export async function listEvents({ search = '', city = '', maxPriceCents = null, sort = 'startsAt' } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('q', search);
  if (city) params.set('city', city);
  if (maxPriceCents != null && maxPriceCents !== '') params.set('maxPriceCents', String(maxPriceCents));
  params.set('sort', sort === 'startsAt' ? 'date' : sort);
  const data = await request(`/api/events?${params.toString()}`);
  return data.events;
}

export const getEvent = (id) => request(`/api/events/${encodeURIComponent(id)}`);
export const listOrganizerEvents = () => request('/api/organizer/events').then((d) => d.events);
export const createEvent = (payload) => request('/api/events', { method: 'POST', body: payload });
export const addTier = (eventId, payload) =>
  request(`/api/events/${encodeURIComponent(eventId)}/tiers`, { method: 'POST', body: payload });
export const publishEvent = (eventId) =>
  request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST', body: {} });
export const unpublishEvent = (eventId) =>
  request(`/api/events/${encodeURIComponent(eventId)}/unpublish`, { method: 'POST', body: {} });

export const createBooking = ({ tierId, quantity }) =>
  request('/api/bookings', { method: 'POST', body: { tierId, quantity } });
export const listMyBookings = () => request('/api/bookings').then((d) => d.bookings);
export const getBooking = (reference) => request(`/api/bookings/${encodeURIComponent(reference)}`);
export const pay = (reference, { cardNumber }) => {
  const cleaned = String(cardNumber || '').replace(/\s+/g, '');
  const paymentToken = cleaned.endsWith('0002') || cleaned.length < 12 ? 'tok_declined' : 'tok_success';
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: { paymentToken },
  });
};
export const cancelBooking = (reference) =>
  request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST', body: {} });

export const checkInTicket = ({ token, eventId }) =>
  request('/api/checkin', { method: 'POST', body: { token, eventId: eventId || undefined } });
