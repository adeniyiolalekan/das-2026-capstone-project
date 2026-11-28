# Security Checklist

- **Password Storage:** Passwords are never stored, logged, or returned; salted `scrypt` hashes with constant-time `timingSafeEqual` checks are used (`src/lib/password.js`).
- **Authentication & Authorization:** Login tokens use HS256 with explicit `alg === "HS256"` validation and expiry (`src/lib/token.js`). Roles (`attendee`, `organizer`, `staff`) and ownership are enforced server-side (`src/http/guards.js`).
- **Signed Ticket QR Tokens:** Paid tickets carry an HMAC-SHA256 signed token containing only booking reference and issued-at timestamp (no PII) signed with a separate `TICKET_SECRET` (`src/lib/ticketToken.js`).
- **Atomic Concurrency & Single-Use Check-In:** Seat reservations and ticket check-ins execute single atomic SQLite `UPDATE` statements (`sold + ? <= capacity` and `WHERE reference = ? AND status = 'paid'`), preventing overselling and duplicate entry.
- **SQL Injection Prevention:** All SQLite queries use prepared statements with `?` placeholders (`src/repositories/sqlite.js`).
- **HTTP Security Headers & Rate Limiting:** Every response sets `Content-Security-Policy` (no inline scripts), `X-Content-Type-Options: nosniff`, and `Referrer-Policy` (`src/http/securityHeaders.js`), while `/api/auth/login` and `/api/checkin` enforce per-IP rate limiting (`src/lib/rateLimit.js`).
