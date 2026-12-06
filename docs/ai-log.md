# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 1

### Prompt 1: domain core in the terminal (docs/build-1.md)
- **What I asked:** Review `src/domain/errors.js`, `src/domain/ids.js`, `src/domain/inventory.js`, `src/domain/waitlistQueue.js`, and `scripts/demo.js`, and run `npm run demo` and `npm run benchmark` to verify capacity checks, whole-cents pricing, O(1) `Map` booking lookup, and FIFO waitlist behavior.
- **What came back:** Verified the core domain models, `DomainError` codes (`SOLD_OUT`, `VALIDATION`), linked-list `Queue`, and benchmark comparisons between `Array.find` (O(n)) and `Map.get` (O(1)).
- **What was wrong (or "nothing"):** Nothing in the domain logic; noticed that `inventory.js` kept validation helpers private inside the module, which later needed to be extracted into `src/domain/validation.js` so services could reuse them cleanly.

## Build 2

### Prompt 1: search, merge sort, and unit tests (docs/build-2.md)
- **What I asked:** Implement pure search, filtering, and stable merge sort (`src/domain/mergeSort.js` and `src/domain/eventSearch.js`) along with `node:test` unit tests covering boundary cases and comparator stability.
- **What came back:** A pure, non-mutating merge sort implementation, case-insensitive text and city filtering, date-range filtering, and unit tests in `test/mergeSort.test.js` and `test/eventSearch.test.js`.
- **What was wrong (or "nothing"):** Filtering with a date-only `to` query (e.g., `2026-12-05`) initially excluded events occurring later that same day because midnight `00:00:00Z` was compared directly; fixed by extending date-only `to` bounds to the end of that day (`23:59:59.999Z`).

### Prompt 2: user stories and acceptance criteria
- **What I asked:** Verify all search, filter, and sort acceptance criteria in `docs/user-stories.md` against invalid query parameters.
- **What came back:** Strict validation rejecting non-integer `maxPriceCents`, invalid dates (`from=yesterday`), and unknown sort keys with `VALIDATION`.
- **What was wrong (or "nothing"):** Nothing — all search and sorting tests passed.

## Build 3

### Prompt 1: Build 3 prompt (docs/build-3.md)
- **What I asked:** Add the architecture diagrams, booking state machine, Node HTTP router/server, configuration, startup script, and tests.
- **What came back:** A layered architecture document, explicit booking transitions, static-file HTTP server, `/health` route, startup configuration, and `node:test` coverage.
- **What was wrong (or "nothing"):** The first server draft relied on an implicit response/request property for HEAD handling and had redundant error-status logic; both were simplified. Added a regression test proving static requests cannot escape `public/`.

## Build 4

### Prompt 1: Build 4 prompt (docs/build-4.md)
- **What I asked:** The Build 4 prompt: an in-memory repository, event and booking services, a mock payment gateway, the API routes, `docs/api-examples.md` and API tests that start the real server.
- **What came back:** `src/repositories/memory.js`, `src/services/eventService.js`, `src/services/bookingService.js`, `src/lib/mockPaymentGateway.js`, `src/http/routes.js`, wiring in `src/server.js`, an error-code-to-status map in `src/http/app.js`, `docs/api-examples.md` and `test/api.test.js`.
- **What was wrong (or "nothing"):** In the Build 3 code, every DomainError came back as 400, so `SOLD_OUT` and `NOT_FOUND` would have had the wrong status; added one code-to-status map in `app.js`. The validation helpers lived privately inside `inventory.js`, so reusing them meant moving them to `src/domain/validation.js` rather than copying. Known gap left on purpose: two bookings at the same moment can both take the last seat (Build 5).
- **Rules I was unsure about:** whether `venue` is required (kept optional, as in Build 2); whether a stranger paying someone else's booking should get 403 or 404 (chose 403 `FORBIDDEN`); added `unpublish`, `GET /api/events/:id` and `GET /api/bookings/:reference`, which the prompt did not list but S04 and the curl examples need.

## Build 5

### Prompt 1: move to SQLite and reproduce the problem (docs/build-5.md)
- **What I asked:** `src/db/schema.sql` and `src/db/connection.js` on `node:sqlite`, a SQLite repository with the same methods as `memory.js`, `scripts/seed.js`, and `scripts/oversell-demo.js` firing 50 bookings at the last seat with `Promise.all`.
- **What came back:** The schema (users, events, ticket_tiers, bookings with PRIMARY KEY, FOREIGN KEY, UNIQUE and CHECK, including `CHECK (sold >= 0 AND sold <= capacity)`), `src/repositories/sqlite.js` with prepared `?` statements, the seed and oversell scripts, and `seed`/`oversell` in `package.json`.
- **What was wrong (or "nothing"):** The CHECK on `sold` did **not** catch the bug: every racing request saved `sold = 9 + 1 = 10`, so the column looked right while 50 bookings existed for 1 seat (a lost update). The demo had to count rows in `bookings`, not just read `sold`. SQLite also ignores FOREIGN KEY unless `PRAGMA foreign_keys = ON` is set on every connection. There is no signup yet, so bookings would fail their FOREIGN KEY on `users`; the repository inserts a bare user row the first time an id is seen (`INSERT OR IGNORE`).
- **Rules I was unsure about:** whether `users` should exist before Build 7 (kept it, with name, email and role empty for now).

### Prompt 2: fix it
- **What I asked:** Reserve seats with one atomic UPDATE and use the changed-row count; add `test/oversell.test.js`; show the demo before and after.
- **What came back:** `reserveSeats` and `releaseSeats` in both repositories, `bookingService.book` using `reserveSeats` instead of read-check-write, `cancel` using `releaseSeats`, and the oversell test. Demo before: 50 succeeded, 59 bookings for 10 seats. After: 1 succeeded, 49 `SOLD_OUT`, 10 bookings for 10 seats.
- **Why a lock variable or a second check does not work:** A second check reads the same stale number, because every request can read before any of them writes; checking twice only makes the gap smaller, not gone. A lock variable lives in one Node process, so a second server process (or a script writing to the same database) never sees it, and a forgotten unlock after an error blocks every later booking.
- **What was wrong (or "nothing"):** If saving the booking failed after the seat was taken, the seat stayed taken forever; added a `releaseSeats` in a `catch`. I checked that the test fails without the fix by putting the Build 4 lines back: all 4 oversell tests failed, then passed again with the fix. Known gap for Build 8: two cancel requests at the same moment could both pass the status check (refunds must release seats exactly once).

## Build 6

### Prompt 1: frontend on mock data (docs/build-6.md)
- **What I asked:** The Build 6 prompt: accessible, zero-framework HTML, CSS, and ES module pages (`public/index.html`, `public/event.html`, `public/css/styles.css`, `public/js/ui.js`, `public/js/mockData.js`, `public/js/api.js`, `public/js/pages/home.js`, `public/js/pages/event.js`) with live search/filter/sort, a 10-minute seat-hold countdown, and mock card checkout.
- **What came back:** Responsive browse and event detail pages, safe DOM builders using `textContent` instead of `innerHTML`, a mock data layer matching the API contract, and mobile-friendly CSS breakpoints.
- **What was wrong (or "nothing"):** The initial `<title>` in `public/index.html` was `Eventicket — Browse Events`, which failed the existing static page check in `test/httpApp.test.js` looking for `Event Ticketing`. Updated `<title>` to `Event Ticketing — Browse Events` and added mobile media queries in `styles.css` so filter inputs and tier rows stack cleanly below `640px`.

## Build 7

### Prompt 1: login, roles, and connected app (docs/build-7.md)
- **What I asked:** The Build 7 prompt: salted `scrypt` password hashing (`src/lib/password.js`), HS256 login tokens (`src/lib/token.js`), `authService.js`, role guards (`src/http/guards.js`), `login.html`, `tickets.html`, `organizer.html`, and connecting `public/js/api.js` to the real REST API.
- **What came back:** Signup/login/profile endpoints (`/api/auth/signup`, `/api/auth/login`, `/api/auth/me`), `session.js` localStorage session handling, role-aware navigation, and `test/auth.test.js`.
- **What was wrong (or "nothing"):** Three things broke on the first run: (1) `src/server.js` checked `pathToFileURL(process.argv)` instead of `process.argv[1]`, throwing `ERR_INVALID_ARG_TYPE` when imported by tests; (2) `public/js/session.js` had a trailing syntax error when adding the conditional `Check-in` link, stopping `home.js` from rendering the header; and (3) old Build 4 tests in `test/api.test.js` still sent `x-user-id` and expected `403 FORBIDDEN` when viewing another attendee's booking. Fixed the startup guard, cleaned up `session.js`, and updated `test/api.test.js` to authenticate with Bearer tokens and enforce `404 NOT_FOUND` privacy on bookings.
- **Rules I was unsure about:** Whether a stranger looking up or paying someone else's booking should receive `403` or `404` (used `404 NOT_FOUND` so valid booking references cannot be enumerated).

## Build 8

### Prompt 1: refunds, waitlist, hold expiry, and test suite (docs/build-8.md)
- **What I asked:** The Build 8 prompt: an injectable clock (`src/lib/clock.js`), pure refund policy (`src/domain/refundPolicy.js`), compare-and-set paid booking cancellations, `seatService.js`, `waitlistService.js`, background maintenance job (`src/jobs/maintenance.js`), UI refund previews and waitlist controls, and `test/build8.test.js`.
- **What came back:** Exact boundary-tested refund calculations (`>= 7 days` 100%, `>= 2 days` 50%, `< 2 days` 0%, `EVENT_STARTED` at/after start), atomic `transitionBookingStatus` updates in both repositories, FIFO waitlist offers with expiration timers, and the maintenance expiry sweep.
- **What was wrong (or "nothing"):** Once paid cancellations with refunds were enabled, an earlier Build 4 regression test expecting `409 INVALID_STATE` on cancelling a paid booking failed; updated that test to assert `200` + `refunded` status on the first cancel and `409 INVALID_TRANSITION` on a second cancel. Also added an `ALTER TABLE` migration check in `src/db/connection.js` so existing `data/ticketing.db` files gain the `refund_cents` column without manual deletion.

## Build 9

### Prompt 1: QR check-in, CI, security, and demo readiness (docs/build-9.md)
- **What I asked:** The Build 9 prompt: HMAC-SHA256 signed QR ticket tokens (`src/lib/ticketToken.js`), QR SVG renderer (`public/js/qr.js`), staff-only atomic check-in (`src/services/checkinService.js`, `public/checkin.html`), per-event staff assignment (`POST /api/events/:id/staff`), security headers (`src/http/securityHeaders.js`), per-IP rate limiting (`src/lib/rateLimit.js`), `.github/workflows/ci.yml`, `.env.example`, `docs/security-checklist.md`, and `test/build9.test.js`.
- **What came back:** Constant-time HMAC ticket verification using `TICKET_SECRET` with only booking reference and issued-at timestamp in the payload (no PII), atomic `paid -> checked_in` transition, CSP headers blocking inline scripts, rate limiting on `/api/auth/login` and `/api/checkin`, and automated GitHub Actions CI.
- **What was wrong (or "nothing"):** (1) Under simultaneous check-in (`Promise.all`), the losing request threw `ALREADY_CHECKED_IN`, which defaulted to HTTP `400` because it was missing from `STATUS_BY_CODE` in `src/http/app.js`—mapped `ALREADY_CHECKED_IN: 409`; (2) `public/js/qr.js` had a truncated SVG `xmlns` string (`http://w3.org`), which prevented the QR SVG image from rendering until fixed to `http://w3.org`; and (3) synced `src/http/openapi.js` so `/docs` documents all Build 7–9 routes.
