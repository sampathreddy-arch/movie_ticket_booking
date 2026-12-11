# CineVault · Movie Ticket Booking System

LG1 · Brief 50 · Main records are Users and Shows.

CineVault lets customers find films by title, genre or language, choose a theatre and show, select up to ten seats, confirm a demo purchase and print a digital ticket. Customers can manage their profile, check history and cancel before showtime. No money changes hands. Administrators use the same login and a separate dashboard for scheduling, screen layouts, prices, users, booking searches, activity and reports.

The project demonstrates role-based access, conflict-free seat allocation and a server-enforced deadline. See [API contracts](docs/API.md), [faculty demonstrations](docs/CHECKPOINTS.md) and [code ownership](docs/TEAM_ROLES.md).

## Install and run

Use Git, Node.js 22 or newer and npm. From the project folder run `npm install`. For a fresh checkout, copy `.env.example` to `.env` with `Copy-Item .env.example .env` in PowerShell. Keep any existing configured file. Never commit credentials. The locally prepared workspace already has a private development configuration.

- Set PORT to 5000, CLIENT_URL to http://localhost:5000, NODE_ENV to development and JWT_EXPIRES_IN to 1d.
- Generate JWT_SECRET with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Use a unique secret per environment.
- Set ADMIN_EMAIL to a dedicated address and ADMIN_PASSWORD to a unique password containing upper and lower case letters and a digit, 8–72 bytes. Use the configured values to sign in. The seed script resets the designated administrator password when rerun. It refuses to promote a customer account.
- Choose one MongoDB option below and set MONGODB_URI accordingly.

### MongoDB Atlas

1. In [Atlas](https://cloud.mongodb.com/) create or select the group's project, then create a cluster in a suitable region. Wait for provisioning.
2. Under Database Access create a database user with read/write permission for the movie_ticket_booking database. Store its password privately. This is separate from the app administrator.
3. Under Network Access allow your current IP or the server's outbound IP. Avoid unrestricted access.
4. Choose Connect, Drivers and Node.js. Copy the supplied SRV URI. Substitute the database username and URL-encoded password, and insert /movie_ticket_booking before the query string. Keep the driver options. Save in .env and restart the server.
5. Run the seeds below. Confirm the health response and inspect users, shows and bookings in Data Explorer. Check the cluster name independently. A connected health response alone does not prove Atlas was used.

### Local replica set

For offline demonstrations after the MongoDB binary has downloaded, use `MONGODB_URI=mongodb://127.0.0.1:27151/movie_ticket_booking?replicaSet=lg1`. Run `npm run db:local` in a separate terminal and leave it open. This starts real MongoDB on loopback with persistent WiredTiger data under .local-db. Use only on a trusted development machine. Skip this step for Atlas. A standalone mongod cannot execute multi-seat transactions.

### Start the application

Run once for each new database, then start the server.

```sh
npm run seed:admin
npm run seed:movies
npm run dev
```

Open [CineVault](http://localhost:5000) and [health](http://localhost:5000/api/health). Use `npm start` instead of the watcher for normal use. Subsequent starts only require the database and server. Demo data covers eight fictional movies and three future dates per movie. Show details store the theatre and screen directly. To edit them use Admin → Shows. Seeding leaves demo shows with active bookings intact.

## Deploy on Render

[Deploy CineVault to Render](https://render.com/deploy?repo=https://github.com/reddy-ship-it/movie_ticket_booking)

Sign in and review the free Node web service in render.yaml. Set MONGODB_URI privately to the Atlas URI including the movie_ticket_booking database name. Render generates JWT_SECRET and supplies PORT and RENDER_EXTERNAL_URL automatically. Leave CLIENT_URL unset. The existing Atlas data needs no reseeding. Allow the service's outbound IP ranges in Atlas Network Access if needed. Check /api/health and /api/shows on the deployed domain before testing sign-in.

## Architecture and schema

HTML5, CSS and browser JavaScript call same-origin Express JSON routes. Node.js middleware checks headers, rates, input, JWTs and permissions. Controllers delegate transactions and reporting to services. Mongoose connects to MongoDB. Only public/ is served. Browser sessions use an HttpOnly cookie. A temporary seat selection can survive navigation in sessionStorage. MongoDB holds all accounts, reservations and show records.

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

Shows also store description, poster URL, genre, language and duration. All models have timestamps. Layout rows, seats per row, aisle and unavailable labels determine bookable capacity. Each seat stores its sale price and shares a bookingId with other seats in its purchase. Cancellation records cancelledAt.

## Rules and security

- **Access** — Catalogue reads are public. Missing or invalid authentication on protected routes gives 401. Non-admin show modifications give 403. Profile and ticket routes check ownership. Registration always creates a customer. bcrypt hashes passwords. JWTs expire and middleware reloads the user. Logout clears the cookie. Independently copied bearer tokens remain usable until expiry or account deletion.
- **Data** — A partial unique index on (showId, seatNumber) covers active records. A transaction writes all selected seats or none. A duplicate returns 409. Version checks coordinate show edits and deletions with purchases. Cancellation updates the group atomically so the same labels can be reserved again without erasing history.
- **Limit** — The server accepts scheduled shows only while now is strictly earlier than showTime minus 15 minutes. Equality and later requests return 400. The seat page refreshes availability. Cancellation remains possible until showtime.
- Helmet, origin restrictions, rate limits, express-validator, input sanitization, escaped output and central error handling protect the API. Use HTTPS, NODE_ENV=production and an explicit CORS_ORIGINS list when hosting. Do not publish .env, local database files or exported Postman tokens.

## API overview

All paths below follow /api. See [examples and status codes](docs/API.md).

| Area | Requests |
| --- | --- |
| Health | GET /health |
| Authentication | POST /auth/register, /auth/login, /auth/logout and GET /auth/me |
| Profiles | GET /users and GET, PUT, DELETE /users/:id |
| Shows | GET, POST /shows and GET, PUT, DELETE /shows/:id and GET /shows/:id/seats |
| Tickets | POST /bookings, GET /bookings/my, GET /bookings/:id and PATCH /bookings/:id/cancel |
| Admin | GET /admin/dashboard, /admin/reports, /admin/users, /admin/bookings |

## Testing and faculty checkpoints

Run `npm run check` for JavaScript syntax and `npm test` for integration tests on an isolated replica set. The first run may download MongoDB. The test suite ignores the application URI. For Postman import [collection.json](postman/collection.json) and [environment.json](postman/environment.json). Select the environment, set local adminEmail and adminPassword values matching your seeded administrator and confirm baseUrl. Use a seeded disposable database because the collection creates users, shows and bookings. Run all folders in order without delays. Tokens and IDs are captured automatically. Guest tests disable the cookie jar. The Postman boundary request arrives slightly after the calculated instant. The deterministic test in tests/ verifies equality directly.

| Checkpoint | Student | Registration | Demonstration |
| --- | --- | --- | --- |
| 1 | Jashwanth | 252U1R7084 | Startup, environment and MongoDB health |
| 2 | Sampath | 252U1R7060 | Registration, unique email and bcrypt |
| 3 | Manish | 252U1R7070 | Login, JWT and logout |
| 4 | Y. Navadeep | 252U1R7100 | Authentication and admin permissions |
| 5 | Mokshith | 252U1R7074 | Profile and show CRUD, booking and cutoff |
| 6 | Varun Kumar | 252U1R7094 | Validation, Postman, concurrency and rollback |

## Troubleshooting and next steps

- For connection errors check the Atlas IP list, encoded password, DNS, database role or local replica terminal. Check that the port matches the configured URI.
- For EADDRINUSE stop your own earlier server or change PORT, CLIENT_URL and Postman baseUrl together. A 403 from a browser can indicate an origin mismatch.
- If the catalogue is empty, verify the database name and future dates. Schedule a new show through Admin if older demo shows still have bookings.
- If a booking fails with 409 refresh the seat map. If it fails with 400 check the deadline and seat labels. For 429 wait for the rate window to reset.
- Use `git status` and review staged files before pushing to the group's GitHub repository. Keep secrets local.
- Possible extensions include waitlists, email confirmations, a separate theatre directory and accessible seat preferences.
#   m o v i e _ t i c k e t _ b o o k i n g  
 