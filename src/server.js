import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createAppServer } from './http/app.js';
import { Router } from './http/router.js';
import { registerApiRoutes } from './http/routes.js';
import { createSystemClock } from './lib/clock.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { createRateLimiter } from './lib/rateLimit.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { createAuthService } from './services/authService.js';
import { createBookingService, HOLD_TTL_MS } from './services/bookingService.js';
import { createCheckinService } from './services/checkinService.js';
import { createEventService } from './services/eventService.js';
import { createSeatService } from './services/seatService.js';
import { createWaitlistService } from './services/waitlistService.js';
import { createMaintenanceJob } from './jobs/maintenance.js';
import { DATABASE_PATH, PORT } from './config.js';

export function createTicketingServer({
  repository = createSqliteRepository(),
  paymentGateway = createMockPaymentGateway(),
  clock = createSystemClock(),
  holdTtlMs = HOLD_TTL_MS,
  offerTtlMs = 15 * 60 * 1000,
  tokenOptions = {},
  ticketOptions = {},
  rateLimitOptions = { maxAttempts: 30, windowMs: 60_000 },
} = {}) {
  const authService = createAuthService({ repository, tokenOptions });
  const eventService = createEventService({ repository });
  const seatService = createSeatService({ repository, clock, offerTtlMs });
  const bookingService = createBookingService({ repository, paymentGateway, seatService, clock, holdTtlMs });
  const waitlistService = createWaitlistService({ repository, seatService, clock });
  const checkinService = createCheckinService({ repository, clock, ticketOptions });
  const maintenanceJob = createMaintenanceJob({ repository, seatService, clock, holdTtlMs });
  const rateLimiter = createRateLimiter(rateLimitOptions);

  const router = registerApiRoutes(new Router(), {
    authService,
    eventService,
    bookingService,
    waitlistService,
    checkinService,
    rateLimiter,
    tokenOptions,
  });
  const server = createAppServer({ router });
  server.maintenanceJob = maintenanceJob;
  return server;
}

export function startServer(port = PORT, databasePath = DATABASE_PATH) {
  const repository = createSqliteRepository({ path: databasePath });
  const server = createTicketingServer({ repository });
  const timer = setInterval(() => {
    server.maintenanceJob.runOnce().catch((err) => console.error('Maintenance job error:', err));
  }, 15_000);
  timer.unref();

  server.on('close', () => {
    clearInterval(timer);
    repository.close();
  });
  server.listen(port, () => {
    console.log(`Event ticketing server listening on port ${port}`);
    console.log(`Data is stored in ${databasePath}`);
    if (!AUTH_SECRET) console.log('AUTH_SECRET is not set: logins end when the server restarts.');
  });

  const shutDown = () => server.close(() => process.exit(0));
  process.once('SIGINT', shutDown);
  process.once('SIGTERM', shutDown);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
