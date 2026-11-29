import { openApiDocument } from './openapi.js';
import { optionalUser, requireRole, requireUser } from './guards.js';

function toNumber(value) {
  return value === undefined || value === '' ? undefined : Number(value);
}

function searchCriteria(query) {
  return {
    q: query.q,
    city: query.city,
    from: query.from,
    to: query.to,
    maxPriceCents: toNumber(query.maxPriceCents),
    onlyAvailable: query.onlyAvailable === 'true' || query.onlyAvailable === '1',
  };
}

function clientIp(request) {
  return request.headers['x-forwarded-for']?.split(',')[0]?.trim() || request.socket?.remoteAddress || 'unknown';
}

export function registerApiRoutes(
  router,
  { authService, eventService, bookingService, waitlistService, checkinService, rateLimiter, tokenOptions },
) {
  router.get('/openapi.json', () => ({ status: 200, body: openApiDocument }));

  router.post('/api/auth/signup', async ({ body }) => ({ status: 201, body: await authService.signup(body) }));
  router.post('/api/auth/login', async ({ request, body }) => {
    rateLimiter?.check(`login:${clientIp(request)}`);
    return { status: 200, body: await authService.login(body) };
  });
  router.get('/api/auth/me', async ({ request }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: { user: await authService.getProfile(user.id) } };
  });

  router.post('/api/events', async ({ request, body }) => {
    const user = requireRole(requireUser(request, tokenOptions), 'organizer', 'staff');
    return { status: 201, body: await eventService.createEvent(user.id, body) };
  });

  router.get('/api/events', async ({ query }) => ({
    status: 200,
    body: await eventService.searchPublishedEventsPage(searchCriteria(query), query.sort || 'date', {
      limit: toNumber(query.limit),
      offset: toNumber(query.offset),
    }),
  }));

  // The organizer's own events, drafts included.
  router.get('/api/my/events', async ({ request }) => ({
    status: 200,
    body: { events: await eventService.listOwnEvents(requireRole(request, 'organizer').id) },
  }));

  router.get('/api/organizer/events', async ({ request }) => {
    const user = requireRole(requireUser(request, tokenOptions), 'organizer', 'staff');
    return { status: 200, body: { events: await eventService.listOrganizerEvents(user.id) } };
  });

  router.get('/api/events/:id', async ({ request, params }) => {
    const user = optionalUser(request, tokenOptions);
    return { status: 200, body: await eventService.getEvent(user?.id, params.id) };
  });

  router.post('/api/events/:id/tiers', async ({ request, params, body }) => {
    const user = requireRole(requireUser(request, tokenOptions), 'organizer', 'staff');
    return { status: 201, body: await eventService.addTier(user.id, params.id, body) };
  });

  router.post('/api/events/:id/publish', async ({ request, params }) => {
    const user = requireRole(requireUser(request, tokenOptions), 'organizer', 'staff');
    return { status: 200, body: await eventService.publishEvent(user.id, params.id) };
  });

  router.post('/api/events/:id/unpublish', async ({ request, params }) => {
    const user = requireRole(requireUser(request, tokenOptions), 'organizer', 'staff');
    return { status: 200, body: await eventService.unpublishEvent(user.id, params.id) };
  });

  router.post('/api/bookings', async ({ request, body }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 201, body: await bookingService.book(user.id, body) };
  });

  router.get('/api/bookings', async ({ request }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: { bookings: await bookingService.listUserBookings(user.id) } };
  });

  router.get('/api/bookings/:reference', async ({ request, params }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: await bookingService.getBooking(user.id, params.reference) };
  });

  router.post('/api/bookings/:reference/pay', async ({ request, params, body }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: await bookingService.pay(user.id, params.reference, body) };
  });

  router.post('/api/bookings/:reference/cancel', async ({ request, params }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: await bookingService.cancel(user.id, params.reference) };
  });

  router.post('/api/waitlist', async ({ request, body }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 201, body: await waitlistService.join(user.id, body) };
  });

  router.get('/api/waitlist', async ({ request }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: { entries: await waitlistService.listForUser(user.id) } };
  });

  router.post('/api/waitlist/:id/accept', async ({ request, params }) => {
    const user = requireUser(request, tokenOptions);
    return { status: 200, body: await waitlistService.acceptOffer(user.id, params.id) };
  });

  router.post('/api/checkin', async ({ request, body }) => {
    rateLimiter?.check(`checkin:${clientIp(request)}`);
    requireRole(requireUser(request, tokenOptions), 'staff');
    return { status: 200, body: await checkinService.checkIn(body) };
  });

  return router;
}
