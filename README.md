# CineVault — Movie Ticket Booking System

Full-stack movie ticket booking platform built for **LG1 Brief 50**. Customers browse movies and shows, pick seats from a live seat map and book them atomically. Administrators manage shows, users, bookings and reports. The application enforces three rules that are assessed during the faculty checkpoints:

| Rule | Behaviour |
| --- | --- |
| **Access Rule** | Guests receive **401**, authenticated normal users receive **403**, administrators are allowed. Only admins may create, update or delete shows. |
| **Data Rule** | A seat can only be booked once per show. A partial unique compound index on `showId + seatNumber` is the database-level guarantee; duplicate or simultaneous requests receive **409**. |
| **Limit Rule** | Booking closes at exactly **15 minutes before showtime**, using server time. The frontend shows the deadline and countdown. |

---

## Team

| # | Name | Registration number | Checkpoint | Responsibility |
| --- | --- | --- | --- | --- |
| 1 | **Jashwanth** | **252U1R7084** | Checkpoint 1 | Project setup, Express app, MongoDB Atlas connection, security middleware, static frontend hosting |
| 2 | **Sampath** | **252U1R7060** | Checkpoint 2 | User registration, `User` model, bcrypt password hashing, registration validation |
| 3 | **Manish** | **252U1R7070** | Checkpoint 3 | Login, JWT signing, HttpOnly cookie sessions, logout, current-user endpoint |
| 4 | **Y. Navadeep** | **252U1R7100** | Checkpoint 4 | Access Rule, authentication/authorization middleware, admin dashboard data, 401/403 behaviour |
| 5 | **Mokshith** | **252U1R7074** | Checkpoint 5 | Show scheduling and layouts, booking flow, seat map, Limit Rule (15-minute cutoff) |
| 6 | **Varun Kumar** | **252U1R7094** | Checkpoint 6 | Data Rule, booking model/indexes, transactions, express-validator, error handling, automated tests |

Full responsibility matrix and viva notes: [`docs/TEAM_ROLES.md`](docs/TEAM_ROLES.md).

---

## Features

### Customer features
- Browse now-showing movies, search, genre and language filters.
- Movie details with synopsis, cast-style metadata, posters and upcoming shows.
- Show listings grouped by movie, date and theatre.
- Live seat map with keyboard-accessible seat buttons.
  - **Green** = available
  - **Blue** = selected
  - **Red** = booked
  - **Grey** = unavailable / not for sale
- Multi-seat selection (up to 10 seats) with a server-calculated total.
- Booking summary with attendee details and the 15-minute deadline countdown.
- Booking confirmation page and a printable digital ticket with a generated barcode.
- My Bookings with active/cancelled filters, totals and cancellation.
- Profile management: name, email, phone and password change (current password required).
- Registration and login with accessible forms and inline validation.

### Administrator features
- Dashboard with users, shows, bookings, revenue, seat availability and recent activity.
- Show management: create, edit, cancel, delete, pricing, theatre/screen and seat layout editor.
- User management: search, role filter, pagination and safe deletion (the last admin cannot be deleted).
- Booking management: grouped ticket view, search by booking ID/customer/movie, status filter, pagination and administrative cancellation.
- Reports: revenue by day, top movies, new users and upcoming-show occupancy.

### Security and quality
- `bcrypt` hashing with cost factor 12; passwords are `select: false` and never serialized.
- JWT in an **HttpOnly, SameSite=Strict** cookie for the browser, plus `Authorization: Bearer` support for Postman.
- No admin registration endpoint; admins are seeded from environment variables only.
- Helmet with a strict Content Security Policy (`script-src 'self'`, no inline event handlers).
- CORS allow-list, request body limits, rate limiting on all APIs and a stricter auth limiter.
- Recursive MongoDB operator sanitization to block query injection.
- Centralized validation and consistent JSON errors with field-level messages.
- MongoDB transactions for multi-seat booking and cancellation.
- Automated integration suite covering all six checkpoints (38 tests).

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, vanilla JavaScript (multi-page, no framework) |
| Backend | Node.js, Express 4 |
| Database | MongoDB Atlas, Mongoose 8 |
| Authentication | JSON Web Tokens (`jsonwebtoken`), bcrypt |
| Validation | express-validator |
| Security | Helmet, CORS, express-rate-limit, custom sanitizer |
| Configuration | dotenv |
| API testing | Postman collection + environment, Supertest |
| Automated tests | `node:test`, `mongodb-memory-server` (replica set) |
| Tooling | nodemon, Git/GitHub |

---

## Architecture

```
Browser (18 static HTML pages + shared JS)
        │  fetch() with HttpOnly cookie
        ▼
Express app (app.js)
  ├─ Helmet / CORS / rate limit / sanitize
  ├─ /api/auth      → authController      (register, login, logout, me)
  ├─ /api/users     → userController      (profile CRUD, admin listing)
  ├─ /api/shows     → showController      (public catalogue, admin CRUD)
  ├─ /api/bookings  → bookingController   (atomic booking, history, cancel)
  └─ /api/admin     → adminController     (dashboard, reports)
        │
        ▼
Services (bookingService, adminService)
        │  Mongoose models + transactions
        ▼
MongoDB Atlas replica set
  ├─ users
  ├─ shows
  └─ bookings  (one document per seat, grouped by bookingId)
```

### Entity relationship diagram

```mermaid
erDiagram
    USER ||--o{ BOOKING : places
    SHOW ||--o{ BOOKING : "has seat reservations"

    USER {
        ObjectId _id PK
        string name
        string email UK
        string password "bcrypt hash, select:false"
        string phone
        string role "user | admin"
        date createdAt
        date updatedAt
    }

    SHOW {
        ObjectId _id PK
        string movieName
        string description
        string posterUrl
        string genre
        string language
        number duration
        string theatreName
        string screenNumber
        date showTime
        number ticketPrice
        object seatLayout "rows, seatsPerRow, aisleAfter, unavailableSeats"
        number totalSeats "derived"
        string status "scheduled | cancelled | completed"
        ObjectId createdBy FK
        date createdAt
        date updatedAt
    }

    BOOKING {
        ObjectId _id PK
        string bookingId "group id shared by seats"
        ObjectId userId FK
        ObjectId showId FK
        string seatNumber
        number ticketPrice
        string bookingStatus "active | cancelled"
        date bookingDate
        date cancelledAt
        date createdAt
        date updatedAt
    }
```

The critical index is:

```js
bookingSchema.index(
  { showId: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { bookingStatus: 'active' } }
);
```

It guarantees one **active** reservation per seat per show, while cancelled documents remain in the collection as history and automatically release their seats.

---

## Project structure

```
.
├── app.js                     Express application and middleware
├── server.js                  Startup and graceful shutdown
├── config/db.js               Mongoose connection helpers
├── models/                    User, Show, Booking
├── controllers/               auth, user, show, booking, admin
├── services/                  bookingService, adminService
├── routes/                    auth, user, show, booking, admin
├── middleware/                auth, admin, validators, errors, sanitization
├── utils/                     token, seats, bookings, ApiError, asyncHandler
├── scripts/
│   ├── seedAdmin.js           Creates/updates the environment-configured admin
│   ├── seedMovies.js          Seeds 8 demo movies × 3 future shows
│   └── checkSyntax.js         Syntax check for every project JS file
├── tests/integration.test.js  38 integration tests, in-memory replica set
├── postman/
│   ├── collection.json        Full API collection with test scripts
│   └── environment.json       Variables and token capture
├── public/
│   ├── index.html             Home
│   ├── pages/                 17 additional pages (incl. 4 admin pages)
│   ├── css/styles.css         Cinematic dark design system
│   ├── js/                    Shared UI + one script per page
│   └── images/posters/        8 locally hosted SVG posters
├── docs/                      API, team roles, checkpoint evidence
├── .env.example
└── package.json
```

### The 18 pages

1. `index.html` — Home
2. `pages/movies.html` — Movie catalogue
3. `pages/movie-details.html` — Movie details
4. `pages/shows.html` — Shows for a movie
5. `pages/seats.html` — Seat selection
6. `pages/booking-summary.html` — Summary and confirmation
7. `pages/booking-confirmation.html` — Success page
8. `pages/ticket.html` — Digital ticket
9. `pages/login.html` — Login
10. `pages/register.html` — Registration
11. `pages/profile.html` — Profile
12. `pages/my-bookings.html` — Booking history
13. `pages/about.html` — About and team
14. `pages/404.html` — Not found
15. `pages/admin-dashboard.html` — Admin dashboard
16. `pages/admin-shows.html` — Show management
17. `pages/admin-users.html` — User management
18. `pages/admin-bookings.html` — Booking management

---

## Getting started

### Prerequisites
- Node.js 18 or newer (verified on Node 26)
- A MongoDB Atlas cluster (a replica set is required for transactions)
- Git (optional, for version control)

### 1. Install dependencies
```bash
npm install
```

### 2. Create the environment file
```bash
copy .env.example .env      # Windows
cp .env.example .env        # macOS / Linux
```

Fill in your own values:

```ini
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/movie_ticket_booking?retryWrites=true&w=majority
JWT_SECRET=<long random value, 32+ characters>
JWT_EXPIRES_IN=1d
ADMIN_NAME=System Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=ChangeMe123!
CORS_ORIGINS=http://localhost:5000
RATE_LIMIT_MAX=500
AUTH_RATE_LIMIT_MAX=100
```

> **Never commit `.env`.** It is already ignored by `.gitignore`. The repository only ships `.env.example` with placeholder values.

MongoDB Atlas setup checklist:
1. Create a free M0 cluster (Atlas clusters are replica sets, so transactions work).
2. Create a database user with read/write access.
3. Allow your IP address under **Network Access**.
4. Copy the driver connection string into `MONGODB_URI` and add the database name.

### 3. Seed the administrator
```bash
npm run seed:admin
```
The script reads `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME` from `.env`. There is deliberately no public endpoint that can create an administrator.

### 4. (Optional) Seed demo movies and shows
```bash
npm run seed:movies
```
Creates 8 fictional movies with three future shows each. Demo shows are marked `isDemo` and cannot be replaced while they have active bookings.

### 5. Run the application
```bash
npm run dev     # nodemon, development
npm start       # plain node, production-style
```

Open <http://localhost:5000>. The API is served from `/api`, the frontend from the same origin.

### npm scripts

| Script | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run seed:admin` | Create or update the environment-configured administrator |
| `npm run seed:movies` | Seed demo movies and future shows |
| `npm run dev` | Start with nodemon |
| `npm start` | Start the server |
| `npm test` | Run the integration suite |
| `npm run check` | Syntax-check all project JavaScript files |

---

## API overview

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | API + database health |
| POST | `/auth/register` | Public | Register a normal user (role is forced to `user`) |
| POST | `/auth/login` | Public | Login, returns JWT + HttpOnly cookie |
| POST | `/auth/logout` | Public | Clears the auth cookie |
| GET | `/auth/me` | Authenticated | Current user |
| GET | `/shows` | Public | List/search/filter upcoming shows |
| GET | `/shows/:id` | Public | Show detail with availability |
| GET | `/shows/:id/seats` | Public | Full seat map, deadline and open state |
| POST | `/shows` | **Admin** | Create show |
| PUT | `/shows/:id` | **Admin** | Update show |
| DELETE | `/shows/:id` | **Admin** | Delete show (blocked with active bookings) |
| POST | `/bookings` | Authenticated | Atomic multi-seat booking |
| GET | `/bookings/my` | Authenticated | Grouped booking history + summary |
| GET | `/bookings/:bookingId` | Owner/Admin | One ticket group |
| PATCH | `/bookings/:bookingId/cancel` | Owner/Admin | Cancel a whole ticket group |
| GET | `/users/:id` | Owner/Admin | Profile |
| PUT | `/users/:id` | Owner/Admin | Update profile/password |
| DELETE | `/users/:id` | Owner/Admin | Delete account (history retained) |
| GET | `/users` | **Admin** | List/search/filter users |
| GET | `/admin/dashboard` | **Admin** | Dashboard statistics |
| GET | `/admin/reports` | **Admin** | Revenue, movies, users, occupancy |
| GET | `/admin/bookings` | **Admin** | Grouped booking list with search/filter |

Full request/response examples: [`docs/API.md`](docs/API.md).

### Standard response shape

```json
{
  "success": true,
  "message": "Human readable message",
  "data": []
}
```

Errors:

```json
{
  "success": false,
  "message": "Please correct the highlighted fields.",
  "errors": [{ "field": "email", "message": "Enter a valid email address." }]
}
```

Status codes used: **200**, **201**, **400** (validation / rule violation), **401** (missing/invalid token), **403** (authenticated but forbidden), **404**, **409** (duplicate seat / conflicting state), **429** (rate limit), **500**, **503** (database unavailable or transactions unsupported).

---

## Access Rule matrix

| Operation | Guest | Normal user | Administrator |
| --- | --- | --- | --- |
| Browse shows / seats | 200 | 200 | 200 |
| View own profile / bookings | 401 | 200 | 200 |
| Book or cancel own seats | 401 | 200 | 200 |
| View another user's booking | 401 | **403** | 200 |
| Create / update / delete show | **401** | **403** | 200/201 |
| List all users | **401** | **403** | 200 |
| Dashboard / reports / admin bookings | **401** | **403** | 200 |

Implementation:
- `middleware/authMiddleware.js` — verifies the JWT and reloads the user so role changes and deletions take effect immediately.
- `middleware/adminMiddleware.js` — returns **401** when `req.user` is missing and **403** for authenticated non-admins.
- `routes/showRoutes.js`, `routes/adminRoutes.js`, `routes/userRoutes.js` — enforce `protect` and `requireAdmin`.

---

## Data Rule and atomic booking

1. Request seats are normalized (trimmed, uppercased, de-duplicated) and validated against the show layout.
2. Booking runs inside `session.withTransaction(...)` with snapshot read concern and majority write concern.
3. Inside the transaction the service checks show status, the 15-minute deadline, layout membership, unavailable seats and existing active bookings.
4. All seat documents share one generated `bookingId` (for example `BK-M8Z1QK-4F2A9C`).
5. The partial unique index is the final concurrency guard. If two requests race, one commits and the other receives **409**; the failed transaction writes nothing.
6. Cancellation updates every active seat in the group to `cancelled` inside a transaction. Documents are retained for history, and the partial index immediately allows the seats to be rebooked.

`mongodb-memory-server` is used by the test suite with a single-node replica set so real transactions are exercised without needing an Atlas account on a marker's machine.

---

## Limit Rule

`utils/seats.js` defines the single source of truth:

```js
const BOOKING_CUTOFF_MINUTES = 15;

function isBookingOpen(show, now = new Date()) {
  if (!show || show.status !== 'scheduled') return false;
  return now.getTime() < getBookingDeadline(show.showTime).getTime();
}
```

Consequences:
- More than 15 minutes remaining → booking allowed.
- **Exactly** 15 minutes remaining → booking closed.
- Inside the final 15 minutes or after showtime → booking rejected with **400** and a clear message.
- The seat endpoint returns `bookingDeadline`, `bookingOpen` and `bookingMessage` so the frontend can display the same deadline without trusting the client clock.

---

## Postman

1. Import `postman/collection.json` and `postman/environment.json` into Postman.
2. Select the **CineVault — Local Development** environment.
3. Set `adminEmail` / `adminPassword` to the values seeded in `.env`.
4. Run the collection folder by folder (or use the Collection Runner).

The collection covers:
- health, registration, login, logout, JWT and cookie checks;
- 401 and 403 Access Rule checks for guests and normal users;
- admin show CRUD;
- multi-seat booking, duplicate seats (**409**), unavailable seats, duplicate labels, rollback and simultaneous requests;
- ownership checks for viewing and cancelling;
- cancellation, rebooking and history;
- the 15-minute window, the exact boundary and an open show;
- dashboard, reports, users, admin bookings and validation errors.

Tokens and IDs are captured automatically into environment variables.

---

## Automated tests

```bash
npm test
```

The suite in `tests/integration.test.js` uses:
- `node:test` and `node:assert/strict`,
- Supertest against the exported Express app,
- `mongodb-memory-server` with a replica set for transactions.

Coverage highlights (38 tests):
- registration, bcrypt hashing, role escalation attempts, duplicate email, weak input;
- login success/failure, JWT, cookie flags, logout, `/me`;
- 401/403 Access Rule on shows, users and admin routes;
- show listing/filtering, seat map, layout derivation, lifecycle safeguards, non-English language values;
- atomic multi-seat booking, duplicate seats, rollback, simultaneous same-seat and overlapping requests;
- ownership, cancellation, rebooking, history and summary totals;
- Limit Rule: 16 minutes, exactly 15 minutes, 10 minutes, non-scheduled shows;
- dashboard/reports, admin booking search, last-admin protection, 404 handling.

To run the same suite against a disposable Atlas database instead of the in-memory server, set `MONGODB_URI` in the test environment and adjust `tests/integration.test.js` to connect to it. The in-memory default keeps the suite self-contained and safe to run in CI.

### Verification status

- `npm run check` — syntax check passed for 52 JavaScript files.
- `npm test` — 38 integration tests, all passing on the in-memory replica set.
- Live Atlas smoke test — passed against a configured Atlas cluster: `/api/health` reported a connected database, the seeded catalogue returned 24 shows, the seat map exposed its 15-minute deadline, a guest show creation returned **401**, and administrator login plus `/api/admin/dashboard` succeeded.
- Live Atlas booking test — passed against the same cluster with a temporary account: registration, atomic 2-seat booking, duplicate-seat **409**, booking history, cancellation, seat release and cleanup. Credentials stay in the local, git-ignored `.env` and are not committed. The full mutation suite still runs on the isolated in-memory replica set.

---

## Security notes

- No secrets are committed. `.env` is git-ignored; `.env.example` contains placeholders only.
- Admin creation is a CLI-only operation using environment credentials.
- Registration hard-codes `role: 'user'` and ignores any role supplied by the client.
- Passwords are hashed with bcrypt cost 12 and excluded from queries and JSON.
- JWT is delivered in an HttpOnly cookie (`SameSite=Strict`, `Secure` in production); Bearer tokens support API clients.
- Helmet CSP permits only same-origin scripts; there are no inline event handlers.
- Rate limits: general API limiter and a stricter authentication limiter.
- Query operators (`$`, dotted keys) are stripped recursively from `req.body`, `req.query` and `req.params`.
- Error responses hide stack traces in production and never leak Mongo credentials.
- Admin show edits cannot change the time, cancel, delete or shrink a layout while active bookings exist.
- Deleting a user retains historical bookings, and the last administrator account cannot be deleted.

---

## Documentation

- [`docs/API.md`](docs/API.md) — endpoint reference, payloads, examples and error contract.
- [`docs/TEAM_ROLES.md`](docs/TEAM_ROLES.md) — team details, exact registration numbers and contribution map.
- [`docs/CHECKPOINTS.md`](docs/CHECKPOINTS.md) — checkpoint-by-checkpoint evidence, demo scripts, Postman folders and viva questions.

---

## Limitations and honest notes

- A live MongoDB Atlas cluster is required to run the deployed application; no credentials are stored in this repository.
- Email delivery, payments and real cinema inventory are out of scope; payments are simulated and posters are locally generated SVG artwork.
- `sessionStorage` holds only the temporary seat-selection draft. It is never used as a database.
- The in-memory test replica set is single-node; Atlas provides a fully managed replica set for production.

---

## License

MIT — created for academic coursework (LG1 Brief 50).
