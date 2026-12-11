# CineVault · Movie Ticket Booking System

LG1 · Brief 50 · Main records are **Users** and **Shows**.

CineVault lets customers find films by title, genre, or language, choose a theatre and show, select up to ten seats, confirm a demo purchase, and print a digital ticket. Customers can manage their profile, check history, and cancel before showtime (no money changes hands). Administrators use the same login and a dedicated dashboard for scheduling, screen layouts, pricing, users, booking searches, activity, and reports.

**Live demo:** [CineVault on Vercel](https://movie-ticket-booking-brown-beta.vercel.app/)

See [API contracts](docs/API.md), [faculty demonstrations](docs/CHECKPOINTS.md), and [code ownership](docs/TEAM_ROLES.md).

---

## Install and run

Use Git, Node.js 22 or newer, and npm. From the project folder run `npm install`, then copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell). Keep any existing configured `.env` and never commit credentials.

### Environment variables

| Variable | Example / Default | Required | Notes |
| --- | --- | --- | --- |
| `PORT` | `5000` | No (defaults to `5000`) | HTTP port for the Express server |
| `NODE_ENV` | `development` | No | Use `production` when deployed |
| `MONGODB_URI` | `mongodb+srv://...` | **Yes** | Atlas or local replica set URI with `/movie_ticket_booking` |
| `JWT_SECRET` | 48-byte hex string | **Yes** | Generate via `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `1d` | No | JWT expiry duration |
| `ADMIN_EMAIL` | Dedicated email | For `seed:admin` | Admin account email; seed will not promote a customer account |
| `ADMIN_PASSWORD` | 8–72 chars (upper, lower, digit) | For `seed:admin` | Resets the designated admin password when rerun |
| `CLIENT_URL` | `http://localhost:5000` | Local CORS | Leave unset on Render unless separating origins |

### Database options

| Option | Connection URI | Setup Notes |
| --- | --- | --- |
| **MongoDB Atlas** | `mongodb+srv://<user>:<password>@<cluster>/movie_ticket_booking?retryWrites=true&w=majority` | Create a cluster, add a `readWrite` user on `movie_ticket_booking`, allow your IP in **Network Access**, and verify documents in Data Explorer. |
| **Local replica set** | `mongodb://127.0.0.1:27151/movie_ticket_booking?replicaSet=lg1` | Run `npm run db:local` in a separate terminal for offline WiredTiger storage under `.local-db` (transactions require a replica set). |

### npm scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `npm start` | `node server.js` | Start the HTTP server |
| `npm run dev` | `nodemon server.js` | Start the server with auto-reload for development |
| `npm run seed:admin` | `node scripts/seedAdmin.js` | Create or reset the `.env`-configured administrator |
| `npm run seed:movies` | `node scripts/seedMovies.js` | Seed 8 fictional movies with 3 future dates each (preserves shows with active bookings) |
| `npm run db:local` | `node scripts/localDb.js` | Start a persistent local MongoDB replica set |
| `npm test` | `node --test --test-concurrency=1` | Run the integration and cutoff test suite on an isolated replica set |
| `npm run check` | `node scripts/checkSyntax.js` | Check JavaScript syntax across project files |

Run once for each new database, then start the server:

```sh
npm run seed:admin
npm run seed:movies
npm run dev
```

Open [CineVault](http://localhost:5000) and [health](http://localhost:5000/api/health). Show details store the theatre and screen directly; edit them via **Admin → Shows**.

---

## Deploy on Render

[Deploy CineVault to Render](https://render.com/deploy?repo=https://github.com/reddy-ship-it/movie_ticket_booking)

| Setting | Value / Action |
| --- | --- |
| Blueprint | `render.yaml` (`cinevault-movie-booking`, free Node 22 web service) |
| Build / Start | `npm ci --omit=dev` → `npm start` |
| Health check | `/api/health` |
| Environment | Set `MONGODB_URI` privately (with `/movie_ticket_booking`); Render generates `JWT_SECRET` and supplies `PORT` and `RENDER_EXTERNAL_URL` automatically. Leave `CLIENT_URL` unset. |
| Verification | Allow Render's outbound IP ranges in Atlas Network Access if needed, then verify `/api/health` and `/api/shows` before testing sign-in. |

---

## Architecture and schema

| Layer | Responsibility |
| --- | --- |
| **Frontend (`public/`)** | HTML5, CSS3, and vanilla browser JS calling same-origin Express JSON routes; uses HttpOnly cookie sessions and `sessionStorage` for temporary seat selection |
| **Middleware** | Helmet CSP, CORS allow-list, rate limiting, `express-validator`, input sanitization, JWT verification, and central error handling |
| **Controllers & Services** | Controllers validate and delegate multi-seat booking transactions and reporting to services |
| **Database (MongoDB)** | Mongoose models for `Users`, `Shows`, and `Bookings` (with timestamps and partial unique seat indexing) |

```mermaid
erDiagram
  USERS ||--o{ SHOWS : schedules
  USERS ||--o{ BOOKINGS : purchases
  SHOWS ||--o{ BOOKINGS : contains
  USERS {
    ObjectId _id PK
    string email UK
    string name
    string password
    string phone
    string role
  }
  SHOWS {
    ObjectId _id PK
    ObjectId createdBy FK
    string movieName
    string theatreName
    string screenNumber
    date showTime
    object seatLayout
    int totalSeats
    number ticketPrice
    string status
  }
  BOOKINGS {
    ObjectId _id PK
    ObjectId userId FK
    ObjectId showId FK
    string bookingId
    string seatNumber
    string bookingStatus
    number ticketPrice
    date bookingDate
  }
```

Shows also store `description`, `posterUrl`, `genre`, `language`, and `duration`. Layout rows, seats per row, aisle, and unavailable labels determine bookable capacity. Each seat stores its sale price and shares a `bookingId` with other seats in its purchase; cancellation records `cancelledAt`.

---

## Rules and security

| Rule / Control | Enforcement |
| --- | --- |
| **Access Rule** | Catalogue reads are public. Missing/invalid auth returns **401**; non-admin show or admin requests return **403**. Profile and ticket routes enforce ownership. Registration hard-codes `user`. Passwords use `bcrypt`, JWTs expire and reload the user, and logout clears the HttpOnly cookie. |
| **Data Rule** | Partial unique index on `(showId, seatNumber)` for `active` bookings. Multi-seat purchases run inside a transaction (all seats or none); duplicates return **409**. Version checks coordinate show edits/deletions; cancellation releases seats without erasing history. |
| **Limit Rule** | Bookings are accepted only while `now < showTime - 15 minutes`. Equality and later requests return **400**. Cancellation remains allowed until showtime. |
| **API Hardening** | Helmet CSP, CORS allow-list, general + auth rate limits, `express-validator`, MongoDB operator sanitization, escaped output, and central error handling. Use HTTPS, `NODE_ENV=production`, and explicit `CORS_ORIGINS` in production. Never commit `.env`, `.local-db`, or exported tokens. |

---

## API overview

All paths below follow `/api`. See [examples and status codes](docs/API.md).

| Area | Endpoints | Access |
| --- | --- | --- |
| **Health** | `GET /health` | Public |
| **Authentication** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Public / Authenticated (`/me`) |
| **Profiles** | `GET /users`, `GET /users/:id`, `PUT /users/:id`, `DELETE /users/:id` | Admin (`GET /users`) / Owner or Admin |
| **Shows** | `GET /shows`, `GET /shows/:id`, `GET /shows/:id/seats`, `POST /shows`, `PUT /shows/:id`, `DELETE /shows/:id` | Public (reads) / Admin (writes) |
| **Tickets** | `POST /bookings`, `GET /bookings/my`, `GET /bookings/:bookingId`, `PATCH /bookings/:bookingId/cancel` | Authenticated / Owner or Admin |
| **Admin** | `GET /admin/dashboard`, `GET /admin/reports`, `GET /admin/users`, `GET /admin/bookings` | Admin only |

---

## Testing and faculty checkpoints

Run `npm run check` for JavaScript syntax and `npm test` for integration tests on an isolated replica set (the test suite ignores `.env`'s `MONGODB_URI`). For Postman, import [collection.json](postman/collection.json) and [environment.json](postman/environment.json), set `adminEmail` and `adminPassword` to match your seeded admin, confirm `baseUrl`, and run all folders in order on a seeded disposable database.

| Checkpoint | Student | Registration | Demonstration |
| --- | --- | --- | --- |
| 1 | Jashwanth | 252U1R7084 | Startup, environment, and MongoDB health |
| 2 | Sampath | 252U1R7060 | Registration, unique email, and bcrypt |
| 3 | Manish | 252U1R7070 | Login, JWT, and logout |
| 4 | Y. Navadeep | 252U1R7100 | Authentication and admin permissions |
| 5 | Mokshith | 252U1R7074 | Profile and show CRUD, booking, and cutoff |
| 6 | Varun Kumar | 252U1R7094 | Validation, Postman, concurrency, and rollback |

---

## Troubleshooting

| Symptom / Status | Likely Cause | Resolution |
| --- | --- | --- |
| **MongoDB connection error** | Atlas IP allow-list, unencoded password, DNS, DB role, or local replica terminal not running | Verify Atlas Network Access, URI credentials, database role, and port |
| **`EADDRINUSE` / Browser `403`** | Port already in use or `CLIENT_URL`/`CORS_ORIGINS` mismatch | Stop the existing server or align `PORT`, `CLIENT_URL`, and Postman `baseUrl` |
| **Empty catalogue** | Wrong database name or past showtimes | Verify `/movie_ticket_booking` in `MONGODB_URI`; re-seed or add future shows via Admin |
| **`409` on booking** | Seat already booked concurrently | Refresh the seat map and pick available seats |
| **`400` on booking** | Past 15-minute cutoff or invalid seat labels | Check the booking deadline and valid seat labels |
| **`429` Too Many Requests** | Rate limit window exceeded | Wait for the 15-minute rate-limit window to reset |
| **Pushing to GitHub** | Unstaged secrets or wrong remote | Run `git status` before pushing and keep `.env` / `.local-db` untracked |
