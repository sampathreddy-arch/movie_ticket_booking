# Faculty Checkpoints — Evidence and Demo Guide

This document maps each checkpoint to the implementation, the files that prove it, the Postman requests to run and the questions likely to be asked. It is written so any team member can demonstrate any checkpoint, while the owning member leads.

Use the README to start a seeded disposable database. For each demonstration, run the indicated requests with the imported Postman environment. The local replica set supports transactions. Verify the group Atlas connection separately.

**Rules referenced throughout**

| Rule | Definition | Implementation |
| --- | --- | --- |
| Access Rule | Guests 401, normal users 403, admins allowed on protected/admin operations | `middleware/authMiddleware.js`, `middleware/adminMiddleware.js`, route guards |
| Data Rule | One active reservation per seat per show; duplicates rejected | Partial unique index in `models/Booking.js`; **409** handling |
| Limit Rule | Booking closes exactly 15 minutes before showtime | `utils/seats.js`; **400** inside the window |

---

## Checkpoint 1 — Project setup, server and database

**Owner:** Jashwanth (252U1R7084)

### Independent demonstration

Run `npm start` in the project folder. Use Postman `GET /api/health`.

No body.

200, success true and database connected.

In Data Explorer check the database name and seeded shows. Compare with the configured cluster without displaying the URI.

### What is implemented
- Node.js + Express application with a clean module layout.
- MongoDB Atlas connection through Mongoose with sensible timeouts.
- `.env` configuration via dotenv, with `.env.example` committed and `.env` ignored.
- Helmet security headers and a strict CSP.
- CORS allow-list, request size limits and rate limiting.
- Static hosting of the 18-page frontend from `/public`.
- Health endpoint and graceful shutdown.
- npm scripts required by the brief: `install`, `seed:admin`, `seed:movies`, `dev`, `start`, `test`.

### Files to show
- `app.js`, `server.js`, `config/db.js`, `package.json`, `.env.example`, `.gitignore`
- `public/index.html`, `public/css/styles.css`

### Live demo
1. `npm install`
2. Copy `.env.example` to `.env` and fill `MONGODB_URI` and `JWT_SECRET`.
3. `npm run seed:admin`
4. `npm run dev`
5. Open `http://localhost:5000` and `GET /api/health`.

### Expected evidence
- Server log: `MongoDB connected: <host> / <db>`.
- Health response contains `database: "connected"` and never contains the URI.
- Starting without `MONGODB_URI` fails with a clear message instead of connecting to an unknown database.
- View source: scripts load from `/js/...`, no inline `onclick`.

### Viva questions
- **Why MongoDB Atlas?** It provides a managed replica set, which the multi-seat transaction requires, and avoids local installation.
- **What does Helmet protect?** Sets headers such as CSP, `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, and HSTS in production.
- **Why rate limit?** Mitigates brute force and abuse; auth routes have a stricter limit.
- **Where are secrets?** Only in `.env`, which is git-ignored.

---

## Checkpoint 2 — Registration and user model

**Owner:** Sampath (252U1R7060)

### Independent demonstration

Run `node --test --test-name-pattern="registers a user" tests/integration.test.js` in the project folder. Use Postman `POST /api/auth/register`.

`{"name":"Faculty Demo","email":"{{userEmail}}","password":"{{userPassword}}"}`

201 with user and token. Repeating the same email gives 409.

Filter users by the generated email. Verify one customer with a bcrypt hash and no plaintext password.

### What is implemented
- `POST /api/auth/register` with name, email, password and optional phone.
- `User` model with unique lowercase email, role enum, timestamps and a hidden password.
- bcrypt hashing in a `pre('save')` hook with cost factor 12.
- `toJSON`/`toObject` transforms remove `password` and `__v`.
- express-validator rules: name 2–80, valid unique email, password 8–72 with upper/lower/digit, phone format.
- HTML stripping on the name; normalized email.
- Role escalation impossible: the controller hard-codes `role: 'user'`.

### Files to show
- `models/User.js`
- `controllers/authController.js` (`register`)
- `middleware/validators.js` (`NAME`, `EMAIL`, `PASSWORD`, `PHONE`, `registerValidator`)
- `public/pages/register.html`, `public/js/auth-pages.js`

### Postman
Folder **01 · Authentication and JWT**
1. **Register customer (unique email)** → **201**; tests assert `role === 'user'`, no password and an HttpOnly cookie.
2. Run it again with the same email manually → **409**.
3. **Invalid registration payload** in folder 07 → **400** with an `errors` array.

### Expected evidence
- Response user object has no `password` field.
- Database document shows `password: "$2b$12$..."`.
- A body containing `"role": "admin"` still creates a `user`.

### Viva questions
- **Why bcrypt?** It is a deliberately slow, salted hash designed for passwords.
- **Why `select: false`?** Prevents accidental password reads in normal queries.
- **How is duplicate email handled twice?** Application check plus a unique index; a race still returns **409** via the 11000 handler.
- **Can a user self-register as admin?** No. There is no endpoint, the controller ignores the field and the admin is seeded from `.env`.

---

## Checkpoint 3 — Login, JWT and sessions

**Owner:** Manish (252U1R7070)

### Independent demonstration

Run `node --test --test-name-pattern="logs in" tests/integration.test.js` in the project folder. Use Postman `POST /api/auth/login`.

`{"email":"{{userEmail}}","password":"{{userPassword}}"}`

200 with token and user. Use folder 01 registration first for fresh credentials.

Check the user ID matches the login response. Signing in must leave the password hash unchanged.

### What is implemented
- `POST /api/auth/login` with bcrypt comparison and a generic failure message.
- JWT signed with `JWT_SECRET`, containing `sub` and `role`, expiry from `JWT_EXPIRES_IN`.
- Token delivered as an HttpOnly, SameSite=Strict cookie; `Secure` in production.
- Bearer token support for Postman/API clients.
- `POST /api/auth/logout` clears the cookie.
- `GET /api/auth/me` returns the current user.
- `protect` middleware reloads the user from MongoDB on every request.
- Frontend never stores the JWT in `localStorage`; `sessionStorage` holds only the transient seat draft.

### Files to show
- `controllers/authController.js` (`login`, `logout`, `getMe`)
- `utils/token.js`
- `middleware/authMiddleware.js`
- `public/js/api.js`, `public/js/ui.js`, `public/js/auth-pages.js`

### Postman
Folder **01 · Authentication and JWT**
1. **Login customer (captures token)** → **200**; token saved automatically.
2. **Current user with bearer token** → **200**.
3. **Protected route without token → 401**.
4. **Login with wrong password → 401**.
5. **Logout clears cookie** → **200**, `Set-Cookie` contains `token=;`.

### Expected evidence
- Browser DevTools: cookie is HttpOnly (not visible to JavaScript).
- Tampering with the token returns **401**.
- Deleting the user and reusing the token returns **401** because the user is reloaded.
- Two different roles receive different authorization outcomes on the same token mechanism.

### Viva questions
- **Why JWT?** Stateless, signed identity that scales and works for both browser and API clients.
- **Why HttpOnly?** JavaScript cannot read it, reducing XSS token theft.
- **Why reload the user?** Role changes and deletions must take effect immediately; a stale token must not preserve admin access.
- **What happens on expiry?** `TokenExpiredError` → **401** with `Session expired. Please log in again.`

---

## Checkpoint 4 — Access Rule (401 / 403 / admin)

**Owner:** Y. Navadeep (252U1R7100)

### Independent demonstration

Start the seeded app and run folder 01 for fresh tokens. Use the administrator login request for admin actions. Run `node --test --test-name-pattern="Access Rule" tests/integration.test.js` in the project folder. Use Postman `POST /api/shows`.

`{"movieName":"Postman Protocol {{$timestamp}}","description":"An administrator-only show created by the Postman collection.","posterUrl":"/images/posters/midnight-protocol.svg","genre":"Thriller / Test","language":"English","duration":118,"theatreName":"Postman Theatre","screenNumber":"Screen 7","showTime":"{{futureShowTime}}","ticketPrice":275,"seatLayout":{"rows":4,"seatsPerRow":6,"aisleAfter":3,"unavailableSeats":["D6"]}}`

Send as guest, customer, then administrator. Expect 401, 403 and 201.

Find the new show by returned ID. Check createdBy matches the admin and that rejected requests created nothing.

### What is implemented
- `protect` → **401** when no token, invalid token or expired token.
- `requireAdmin` → **403** for an authenticated non-admin.
- Admin-only show create/update/delete.
- Admin-only user listing, dashboard, reports and grouped bookings.
- Ownership checks for viewing/updating/cancelling bookings and profiles.
- Admin accounts only from the seed script; no public admin registration.
- Last administrator protected from deletion (**409**).
- Admin UI shell that hides links and redirects non-admins.

### Files to show
- `middleware/authMiddleware.js`, `middleware/adminMiddleware.js`
- `routes/showRoutes.js`, `routes/adminRoutes.js`, `routes/userRoutes.js`
- `controllers/userController.js`
- `controllers/adminController.js`, `services/adminService.js`

### Postman
Folder **03 · Access Rule (401 / 403 / admin)**
1. **Create show as guest → 401**
2. **Create show as customer → 403**
3. **Create show as administrator → 201**
4. **Update show as customer → 403**
5. **Update show as administrator → 200**
6. **Delete show as customer → 403**
7. **Delete show as administrator → 200**

Folder **06 · Administrator dashboard and reports**
- Dashboard/reports/users/admin bookings as admin → 200.
- Same routes as customer → 403.
- Same routes as guest → 401.

Folder **04 · Booking, Data Rule and ownership**
- Second customer views the owner's booking → **403**.
- Owner views it → 200.
- Administrator views it → 200.

### Expected evidence
- The same endpoint returns different status codes solely based on identity and role.
- A normal user is never treated as a guest; they receive **403**, not **401**.
- A guest is never treated as a normal user; they receive **401**.

### Viva questions
- **401 vs 403?** 401 = not authenticated; 403 = authenticated but not authorized.
- **Why check the role server-side rather than hide buttons?** UI hiding is cosmetic; the API is the security boundary.
- **How is the last admin protected?** `deleteUser` counts admins and returns **409** if only one exists.
- **Can an admin change another user's role?** Not through these endpoints; roles are managed only by the seed script.

---

## Checkpoint 5 — Shows, bookings and the Limit Rule

**Owner:** Mokshith (252U1R7074)

### Independent demonstration

Start the seeded app and run folder 01 for fresh tokens. Use the administrator login request for admin actions. Run `node --test --test-name-pattern="Limit Rule" tests/integration.test.js` in the project folder. Use Postman `POST /api/bookings`.

`{"showId":"{{windowShowId}}","seatNumbers":["A1"]}`

Use folder 05 to create a show ten minutes away. Expect 400. Repeat with openShowId for 201.

Filter bookings by each show ObjectId. Only the open show should have a new active A1. Compare its bookingDate with showTime.

### What is implemented
- Show schema with movie metadata, theatre, screen, time, price, seat layout and derived capacity.
- Public catalogue with search, genre, language, status and pagination.
- Public show detail with booked/available seat counts.
- Public seat map endpoint returning rows, seat statuses, deadline and open state.
- Admin show CRUD with safeguards around active bookings.
- Atomic multi-seat booking (1–10 seats) and grouped ticket history.
- Cancellation until showtime, retaining history and releasing seats.
- Limit Rule: `now < showTime - 15 minutes`, evaluated with server time.
- Frontend countdown, disabled seats when closed and clear messages.
- Demo seeding of 8 movies × 3 future shows.

### Files to show
- `models/Show.js`, `controllers/showController.js`
- `services/bookingService.js`
- `utils/seats.js` (`BOOKING_CUTOFF_MINUTES`, `isBookingOpen`, `getBookingDeadline`, `buildSeatMap`)
- `public/pages/{shows,seats,booking-summary,my-bookings}.html` and scripts
- `scripts/seedMovies.js`

### Postman
Folder **05 · Limit Rule (15-minute cutoff)**
1. Create a show 10 minutes away → book → **400**, message mentions 15 minutes.
2. Create a show exactly 15 minutes away → book → **400**.
3. Create a show 60 minutes away → book → **201**.
4. `GET /shows/:id/seats` on the 10-minute show → `bookingOpen: false`, `bookingDeadline` present.

Folder **02 · Public catalogue and seats**
- List, search, detail, seat map and invalid-ID checks.

Folder **04 · Booking, Data Rule and ownership**
- Multi-seat booking, group history, cancellation, rebooking.

### Expected evidence
- Show capacity equals `rows × seatsPerRow − unavailable`.
- The exact 15-minute boundary is closed.
- The UI countdown matches the server deadline.
- A show with active bookings cannot be deleted, cancelled or time-shifted.

### Viva questions
- **Why exactly 15 minutes?** The brief's Limit Rule; the comparison is strict `<`, so the boundary is closed.
- **Why server time?** Client clocks can be wrong or manipulated.
- **Why can cancellation happen after booking closes?** The rules only restrict booking; cancellation is allowed until the show starts.
- **What happens if a show is cancelled?** New bookings are rejected; existing active bookings block the status change until handled.

---

## Checkpoint 6 — Data Rule, transactions, validation and tests

**Owner:** Varun Kumar (252U1R7094)

### Independent demonstration

Start the seeded app and run folder 01 for fresh tokens. Use the administrator login request for admin actions. Run `npm test` in the project folder. Use Postman `POST /api/bookings`.

`{"showId":"{{showId}}","seatNumbers":["D1","D2"]}`

In folder 04 create the show and reserve D1 first. Expect 409 for the pair. Run the C1 race for one 201 and one 409.

Inspect the active partial unique index in bookings. Filter by showId and active status. D1 and C1 occur once each and D2 is absent.

### What is implemented
- Booking model stores one document per seat; seats bought together share a `bookingId`.
- Partial unique compound index on `{ showId, seatNumber }` for `bookingStatus: 'active'`.
- Multi-seat booking inside `session.withTransaction` with snapshot reads and majority writes.
- Duplicate key (11000) → **409**; write conflict (112) → **409**; non-replica-set transaction (20) → **503**.
- Cancellation updates all active seats in the group atomically and retains history.
- express-validator rules for every write endpoint, with field-level 400 responses.
- Centralized error middleware: Mongoose validation, cast errors, duplicate keys, JWT errors, production-safe stacks.
- Recursive MongoDB operator sanitization.
- Integration tests covering all six checkpoints.
- Complete Postman collection with automated assertions.

### Files to show
- `models/Booking.js`
- `services/bookingService.js`
- `middleware/validators.js`, `middleware/validationMiddleware.js`, `middleware/errorMiddleware.js`
- `utils/sanitize.js`, `utils/ApiError.js`
- `tests/integration.test.js`
- `postman/collection.json`, `postman/environment.json`

### Live/Postman demo
Folder **04 · Booking, Data Rule and ownership**
1. **Book two seats atomically → 201** — both seats share one booking ID; total = price × 2.
2. **Duplicate seat → 409**.
3. **Unavailable layout seat → 409**.
4. **Duplicate seats in one request → 400**.
5. **Rollback: D1 taken + D2 free → 409** — a follow-up seat-map check proves `D2` is still `available`.
6. **Concurrent duplicate seat** — two simultaneous requests for `C1`; assertions require `[201, 409]` and one booked seat.

Folder **07 · Validation and error handling**
- Invalid registration → **400** with `errors`.
- Past show time → **400**.
- Invalid layout → **400**.
- Unknown API route → JSON **404**.

### Automated evidence
```bash
npm test
```
Expected tail:

Check that the test summary has zero failures and skips.

Key test names:
- `books multiple seats atomically under one booking ID`
- `returns 409 when a seat is already booked`
- `rolls back the whole multi-seat request when one seat is taken`
- `serialises simultaneous requests for the same seat with the unique index`
- `rejects concurrent overlapping multi-seat requests without partial writes`
- `cancels a whole ticket group, retains history and releases seats for rebooking`
- `rejects booking at exactly 15 minutes before showtime`

### Expected evidence
- MongoDB index list contains `uniq_active_show_seat` with `partialFilterExpression: { bookingStatus: 'active' }`.
- Two active documents for the same seat and show are impossible.
- A cancelled booking remains visible in history but does not block rebooking.
- A failed multi-seat transaction leaves no partial documents.

### Viva questions
- **Why is an application check not enough?** Two requests can both pass the check before either writes; only the unique index serializes them.
- **Why a partial index?** Cancelled rows must remain for history but must not block the seat.
- **Why transactions?** Multi-seat booking must be all-or-nothing.
- **Why `snapshot` / `majority`?** Consistent reads during the transaction and durable writes acknowledged by a majority.
- **How do tests run without Atlas?** `mongodb-memory-server` starts a real single-node replica set, so transactions behave like Atlas.
- **What if the database is not a replica set?** The API returns **503** with an explicit message rather than silently corrupting atomicity.

---

## Cross-checkpoint demonstration order

Use this sequence for a smooth viva:

1. **Setup** — start the server, show health, show the home page (Checkpoint 1).
2. **Register** — create a customer, inspect the hashed password (Checkpoint 2).
3. **Login** — show cookie, `/me`, wrong password and no-token 401 (Checkpoint 3).
4. **Access Rule** — attempt show creation as guest/user/admin (Checkpoint 4).
5. **Limit Rule** — create 10-minute, 15-minute and 60-minute shows; attempt bookings (Checkpoint 5).
6. **Data Rule** — book seats, duplicate request, simultaneous requests, rollback, cancel and rebook (Checkpoint 6).
7. **Admin** — dashboard, booking management, user list (Checkpoints 4–6).
8. **Automated evidence** — run `npm test` and show the current test summary.

