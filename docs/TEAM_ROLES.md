# Team Roles and Contributions

**Project:** CineVault — Movie Ticket Booking System
**Brief:** LG1 Brief 50
**Stack:** HTML5, CSS3, JavaScript, Node.js, Express, MongoDB Atlas, Mongoose, JWT, bcrypt

All six members contributed to a working full-stack application. The table below is the authoritative record of names, registration numbers and checkpoint ownership. The same details appear on the public About page.

| # | Name | Registration number | Checkpoint | Primary responsibility |
| --- | --- | --- | --- | --- |
| 1 | Jashwanth | **252U1R7084** | Checkpoint 1 | Environment, server bootstrap, MongoDB connection, security and static hosting |
| 2 | Sampath | **252U1R7060** | Checkpoint 2 | Registration, user schema, password hashing and input validation |
| 3 | Manish | **252U1R7070** | Checkpoint 3 | Login, JWT issuance, cookie sessions, logout and current-user identity |
| 4 | Y. Navadeep | **252U1R7100** | Checkpoint 4 | Access Rule, authentication/authorization middleware, admin data endpoints |
| 5 | Mokshith | **252U1R7074** | Checkpoint 5 | Shows, seat layouts, booking flow, seat map and the 15-minute Limit Rule |
| 6 | Varun Kumar | **252U1R7094** | Checkpoint 6 | Data Rule, booking indexes, transactions, validation, errors and automated tests |

---

## 1. Jashwanth — 252U1R7084 — Checkpoint 1

**Scope:** project foundation and runtime.

**Files and areas**
- `server.js` — loads `.env`, validates required configuration, connects to MongoDB, starts Express, handles graceful shutdown and unhandled rejections.
- `config/db.js` — Mongoose connection with timeouts and pool size; explicit error when `MONGODB_URI` is missing.
- `app.js` — Helmet CSP, CORS allow-list, rate limiters, JSON body limits, cookie parser, sanitization, static frontend, API composition, health endpoint.
- `package.json`, `.env.example`, `.gitignore` — scripts, dependencies and secret hygiene.
- `public/css/styles.css`, `public/index.html`, shared layout in `public/js/ui.js` — visual foundation.

**Evidence for the viva**
- `GET /api/health` returns database state without credentials.
- CSP blocks inline scripts; all page scripts are external files under `/public/js`.
- `.env` is ignored, `.env.example` is committed.
- Server refuses to start when `MONGODB_URI` or `JWT_SECRET` is missing.

**Talking points**
- Why Atlas: managed replica set required for transactions.
- Why Helmet/CORS/rate limiting: defence in depth for a public booking API.
- How static frontend and API share an origin, which keeps cookies simple and avoids CORS in the browser.

---

## 2. Sampath — 252U1R7060 — Checkpoint 2

**Scope:** registration and the user data model.

**Files and areas**
- `models/User.js` — schema, unique email, role enum, `select: false` password, bcrypt pre-save hook (cost 12), JSON transforms that delete the password and `__v`.
- `controllers/authController.js` — `register` hard-codes `role: 'user'` and rejects duplicate emails with **409**.
- `middleware/validators.js` — name, email, password and phone rules; HTML stripping.
- `public/pages/register.html`, `public/js/auth-pages.js` — accessible registration form with inline errors.

**Evidence for the viva**
- Register normally → **201** and the response has no `password`.
- Inspect MongoDB → the stored password is a `$2b$12$...` bcrypt hash.
- Send `"role": "admin"` in the registration body → the created account is still `user`.
- Register the same email twice → **409**.
- Weak password or invalid email → **400** with field errors.

**Talking points**
- Why bcrypt rather than reversible encryption.
- Why the schema hides the password by default.
- Why role escalation is blocked at the controller and schema layers.

---

## 3. Manish — 252U1R7070 — Checkpoint 3

**Scope:** login, JWT and session lifecycle.

**Files and areas**
- `controllers/authController.js` — `login`, `logout`, `getMe`; generic invalid-credentials message.
- `utils/token.js` — signs HS256 JWTs with `sub` and `role`, sets/clears the HttpOnly cookie, accepts Bearer tokens.
- `middleware/authMiddleware.js` — verifies the token, rejects expired/invalid tokens with **401**, reloads the user from MongoDB.
- `public/js/api.js`, `public/js/ui.js`, `public/js/auth-pages.js` — browser session handling without putting the JWT in `localStorage`.

**Evidence for the viva**
- Login with correct credentials → **200**, token returned, `Set-Cookie` includes `HttpOnly`.
- Wrong password → **401** with the same message as an unknown email.
- Call `/api/auth/me` with the Bearer token → current user.
- Call it with no token or a tampered token → **401**.
- Logout → cookie cleared; `/api/auth/me` without a new login → **401**.
- Delete a user in the database and reuse their token → **401** because the user is reloaded.

**Talking points**
- Why HttpOnly cookies reduce XSS token theft.
- Why Bearer support is still provided for Postman.
- Why the server reloads the user on each request instead of trusting stale role claims.
- `SameSite=Strict` and `Secure` in production.

---

## 4. Y. Navadeep — 252U1R7100 — Checkpoint 4

**Scope:** Access Rule and role-based authorization.

**Files and areas**
- `middleware/authMiddleware.js` — `protect` (401 for guests).
- `middleware/adminMiddleware.js` — `requireAdmin` (403 for authenticated non-admins).
- `routes/showRoutes.js` — admin-only create/update/delete.
- `routes/adminRoutes.js` — dashboard, reports, users and admin bookings.
- `routes/userRoutes.js` — admin-only user enumeration; ownership checks in `controllers/userController.js`.
- `controllers/adminController.js`, `services/adminService.js`, `public/pages/admin-*.html`, `public/js/admin-*.js` — admin dashboard and management UI.

**Access Rule evidence**

| Request | Expected | Where tested |
| --- | --- | --- |
| `POST /api/shows` with no token | **401** | Postman folder 03, integration test |
| `POST /api/shows` with a normal user token | **403** | Postman folder 03, integration test |
| `POST /api/shows` with an admin token | 201 | Postman folder 03, integration test |
| `GET /api/admin/dashboard` as guest / user / admin | 401 / 403 / 200 | Postman folder 06, integration test |
| `GET /api/admin/users` as user | 403 | Postman folder 06, integration test |
| `GET /api/bookings/:id` as a stranger | 403 | Postman folder 04, integration test |

**Talking points**
- The difference between authentication (401) and authorization (403).
- Why the order is `protect` then `requireAdmin`.
- Why admin accounts cannot be registered publicly.
- Why the last administrator is protected from deletion.

---

## 5. Mokshith — 252U1R7074 — Checkpoint 5

**Scope:** shows, seat layouts, booking flow and the Limit Rule.

**Files and areas**
- `models/Show.js` — show schema, derived `totalSeats` virtual, validation hooks.
- `controllers/showController.js` — public catalogue/search/detail/seats and admin CRUD with lifecycle safeguards.
- `services/bookingService.js` — booking creation, seat availability, grouped ticket reads, cancellation.
- `utils/seats.js` — seat labels, seat map, `BOOKING_CUTOFF_MINUTES = 15`, `isBookingOpen`, deadline messages.
- `public/pages/{movies,movie-details,shows,seats,booking-summary,booking-confirmation,ticket,my-bookings}.html` and matching scripts.
- `scripts/seedMovies.js` — demo catalogue with three future shows per movie.

**Limit Rule evidence**
- 16 minutes remaining → **201**.
- Exactly 15 minutes remaining → **400** (`now < deadline` is false at the boundary).
- 10 minutes remaining → **400** with a message mentioning 15 minutes.
- Cancelled show → **400**, `not open for booking`.
- `GET /api/shows/:id/seats` exposes `bookingDeadline`, `bookingOpen` and `bookingMessage`.
- Frontend shows a countdown and disables seat selection when closed.

**Show lifecycle safeguards**
- Cannot change `showTime` while active bookings exist.
- Cannot cancel or complete a show with active bookings.
- Cannot delete a show with active bookings.
- Cannot mark an actively booked seat unavailable or shrink the layout around it.

**Talking points**
- Why the deadline uses server time only.
- Why the show model derives `totalSeats` instead of accepting it from the client.
- How the seat map statuses map to UI colours (available/selected/booked/unavailable).
- Why cancellation is allowed until showtime but booking closes 15 minutes earlier.

---

## 6. Varun Kumar — 252U1R7094 — Checkpoint 6

**Scope:** Data Rule, transactions, validation, error handling and testing.

**Files and areas**
- `models/Booking.js` — one document per seat, shared `bookingId`, `bookingStatus`, and the critical partial unique index:

  ```js
  bookingSchema.index(
    { showId: 1, seatNumber: 1 },
    { unique: true, partialFilterExpression: { bookingStatus: 'active' } }
  );
  ```

- `services/bookingService.js` — `session.withTransaction`, snapshot reads, majority writes, duplicate-key (11000) and write-conflict (112) handling, whole-group cancellation.
- `middleware/validators.js`, `middleware/validationMiddleware.js` — express-validator rules and consistent 400 responses.
- `middleware/errorMiddleware.js`, `utils/ApiError.js` — centralized error responses, 11000 → 409, production-safe stack handling.
- `utils/sanitize.js` — recursive Mongo operator stripping.
- `tests/integration.test.js` — integration tests with `node:test`, Supertest and a `mongodb-memory-server` replica set.
- `postman/collection.json`, `postman/environment.json` — manual verification scripts.

**Data Rule evidence**
- Same seat, same show → **409**.
- Same seat label twice in one request → **400**.
- Two simultaneous requests for the same seat → exactly one **201**, one **409**, one active reservation.
- Two overlapping multi-seat requests → one commits as a whole, the other writes nothing.
- Rollback: `D1` already booked plus free `D2` → **409**, and `D2` remains `available`.
- Cancel a group → all seats become `cancelled`, history is retained, seats can be rebooked.

**Talking points**
- Why the application-level pre-check is not enough without a unique index.
- Why the index is partial instead of full unique.
- How transactions make multi-seat booking all-or-nothing.
- Why `readConcern: snapshot` and `writeConcern: majority` are used.
- How the test suite proves atomicity and concurrency without an external database.

---

## Shared responsibilities

Although each member owns a checkpoint, the following were reviewed together:

- API contract and response shapes across controllers.
- Frontend navigation, empty states, error states and accessibility.
- Responsive dark cinematic design and mobile navigation.
- Postman collection walkthrough and viva rehearsal.
- README, API documentation and checkpoint evidence.

## Contribution summary

| Member | Backend | Frontend | Database | Security | Testing / docs |
| --- | --- | --- | --- | --- | --- |
| Jashwanth | App bootstrap, health | Home, design system | Connection | Helmet, CORS, rate limits | Setup docs |
| Sampath | Registration | Register page | User model, hashing | Validation, no role escalation | Registration tests |
| Manish | Login/logout/me | Auth client, session UI | — | JWT, cookies | JWT tests |
| Y. Navadeep | Admin routes and data | Admin dashboard/pages | — | 401/403 middleware, ownership | Access Rule tests |
| Mokshith | Shows and bookings | Catalogue, seats, tickets | Show model, seat map | Lifecycle safeguards | Limit Rule tests |
| Varun Kumar | Booking transactions | Error/empty states | Booking model, indexes | Validation, sanitization, errors | Full integration suite, Postman |
