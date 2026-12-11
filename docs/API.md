# API Reference — CineVault

Base URL (local): `http://localhost:5000/api`

All requests and responses use JSON unless stated otherwise. The frontend uses the HttpOnly auth cookie automatically; API clients may send `Authorization: Bearer <token>` instead.

---

## Authentication model

| Mechanism | Used by | Header / storage |
| --- | --- | --- |
| HttpOnly cookie | Browser | `Set-Cookie: token=<jwt>; HttpOnly; SameSite=Strict; Path=/` |
| Bearer token | Postman, API clients | `Authorization: Bearer <jwt>` |

The JWT contains `sub` (user id) and `role`, and expires according to `JWT_EXPIRES_IN` (default `1d`). On every protected request the server reloads the user from MongoDB, so deleted accounts and role changes apply immediately.

**Token precedence:** a valid `Authorization: Bearer` token is used first, otherwise the cookie.

### Standard success envelope

```json
{
  "success": true,
  "message": "Optional human readable message",
  "data": []
}
```

### Standard error envelope

```json
{
  "success": false,
  "message": "Please correct the highlighted fields.",
  "errors": [
    { "field": "email", "message": "Enter a valid email address." }
  ]
}
```

`errors` is present for validation failures (400). In development a `stack` may be included; production never exposes stack traces.

### Status codes

| Code | Meaning in this API |
| --- | --- |
| 200 | Successful read/update/cancel/logout |
| 201 | Resource created (registration, show, booking) |
| 400 | Validation error or business-rule violation (deadline closed, already cancelled, past showtime) |
| 401 | Missing, invalid or expired token; wrong login credentials |
| 403 | Authenticated but not allowed (normal user on admin route, non-owner booking) |
| 404 | Resource not found |
| 409 | Duplicate seat/email, conflicting show state, seat unavailable |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |
| 503 | Database unavailable or transactions unsupported |

### Rate limits

| Scope | Default | Environment variable |
| --- | --- | --- |
| `/api/auth/*` | 100 requests / 15 min | `AUTH_RATE_LIMIT_MAX` |
| Other `/api/*` | 500 requests / 15 min | `RATE_LIMIT_MAX` |

Rate-limit headers (`RateLimit-*`) are returned. Exceeding a limit returns **429** with `success: false`.

---

## Health

### `GET /health`

Public. Reports API and database state without exposing credentials.

**200 / 503**

```json
{
  "success": true,
  "message": "API and MongoDB are healthy.",
  "service": "movie-ticket-booking",
  "environment": "development",
  "uptimeSeconds": 42,
  "database": "connected",
  "timestamp": "2026-12-11T09:00:00.000Z"
}
```

---

## Authentication

### `POST /auth/register`

Public. Creates a normal user. Any `role` sent by the client is ignored.

**Body**

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | 2–80 chars, HTML stripped |
| `email` | string | yes | valid, max 254, normalized, unique |
| `password` | string | yes | 8–72 chars, uppercase, lowercase and a number |
| `phone` | string | no | 7–20 chars, digits/`+`/spaces/`-`/`()` |

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "Password1",
  "phone": "+91 90000 11111"
}
```

**201**

```json
{
  "success": true,
  "message": "Registration successful.",
  "token": "<jwt>",
  "user": {
    "_id": "65f...",
    "name": "Asha Rao",
    "email": "asha@example.com",
    "phone": "+91 90000 11111",
    "role": "user",
    "createdAt": "2026-12-11T09:00:00.000Z",
    "updatedAt": "2026-12-11T09:00:00.000Z"
  }
}
```

Also sets the HttpOnly cookie. Errors: **400** invalid input, **409** duplicate email.

---

### `POST /auth/login`

Public.

```json
{ "email": "asha@example.com", "password": "Password1" }
```

**200** — same body shape as registration, with a fresh token and cookie.

**401** — generic `Invalid email or password.` (avoids account enumeration).

---

### `POST /auth/logout`

Public. Clears the cookie.

**200**

```json
{ "success": true, "message": "Logged out successfully." }
```

---

### `GET /auth/me`

Authenticated.

**200**

```json
{ "success": true, "user": { "_id": "65f...", "name": "Asha Rao", "role": "user" } }
```

**401** without a valid token.

---

## Shows

### `GET /shows`

Public catalogue. Only scheduled, future shows are returned by default.

**Query parameters**

| Param | Type | Default | Description |
| --- | --- | --- | --- |
| `search` | string | — | Case-insensitive match on movie, theatre, genre, language |
| `genre` | string | — | Partial, case-insensitive genre match |
| `language` | string | — | Exact, case-insensitive language match |
| `status` | `scheduled` \| `cancelled` \| `completed` | — | Explicit status filter |
| `includePast` | `true` | — | Include past shows (used with no `status`) |
| `page` | integer | 1 | Page number |
| `limit` | integer | 100 | Max 100 |

**200**

```json
{
  "success": true,
  "data": [
    {
      "_id": "65f...",
      "movieName": "The Last Horizon",
      "genre": "Sci-Fi / Adventure",
      "language": "English",
      "duration": 128,
      "theatreName": "PVR ICON · Forum Mall",
      "screenNumber": "Screen 1",
      "showTime": "2026-12-12T14:30:00.000Z",
      "ticketPrice": 380,
      "seatLayout": { "rows": 8, "seatsPerRow": 12, "aisleAfter": 6, "unavailableSeats": ["H11", "H12"] },
      "totalSeats": 94,
      "status": "scheduled",
      "createdBy": { "_id": "65f...", "name": "System Administrator", "email": "admin@example.com" }
    }
  ],
  "pagination": { "page": 1, "limit": 100, "total": 24, "pages": 1 }
}
```

---

### `GET /shows/:id`

Public. Returns one show with live availability.

**200**

```json
{
  "success": true,
  "show": {
    "_id": "65f...",
    "movieName": "The Last Horizon",
    "totalSeats": 94,
    "bookedSeats": 2,
    "availableSeats": 92
  }
}
```

**400** malformed id, **404** not found.

---

### `GET /shows/:id/seats`

Public. Returns the complete colour-ready seat map and deadline state.

**200**

```json
{
  "success": true,
  "show": {
    "_id": "65f...",
    "movieName": "The Last Horizon",
    "screenNumber": "Screen 1",
    "status": "scheduled",
    "totalSeats": 94,
    "seatLayout": { "rows": 8, "seatsPerRow": 12, "aisleAfter": 6, "unavailableSeats": ["H11", "H12"] }
  },
  "seats": [
    {
      "row": "A",
      "seats": [
        { "seatNumber": "A1", "status": "available" },
        { "seatNumber": "A2", "status": "booked" },
        { "seatNumber": "A3", "status": "selected" }
      ]
    }
  ],
  "bookedSeats": ["A2"],
  "unavailableSeats": ["H11", "H12"],
  "totalSeats": 94,
  "totalBookable": 94,
  "availableSeats": 93,
  "bookingDeadline": "2026-12-12T14:15:00.000Z",
  "bookingOpen": true,
  "bookingMessage": "Booking open"
}
```

`status` is `available`, `booked` or `unavailable`. Selected state is added client-side. When closed, `bookingOpen` is `false` and `bookingMessage` explains why.

---

### `POST /shows` — Admin only

Guests **401**, normal users **403**.

**Body**

| Field | Type | Rules |
| --- | --- | --- |
| `movieName` | string | required, max 150 |
| `description` | string | required, max 3000, HTML stripped |
| `posterUrl` | string | optional |
| `genre` | string | required, max 80 |
| `language` | string | required, max 50 |
| `duration` | integer | 1–600 minutes |
| `theatreName` | string | required, max 120 |
| `screenNumber` | string | required, max 40 |
| `showTime` | ISO date | must be in the future |
| `ticketPrice` | number | 1–100000 |
| `seatLayout.rows` | integer | 1–26 |
| `seatLayout.seatsPerRow` | integer | 1–30 |
| `seatLayout.aisleAfter` | integer | optional, within row |
| `seatLayout.unavailableSeats` | string[] | valid labels within the layout |

```json
{
  "movieName": "Midnight Protocol",
  "description": "A disgraced cyber analyst has one night to stop a city-wide blackout.",
  "posterUrl": "/images/posters/midnight-protocol.svg",
  "genre": "Thriller / Action",
  "language": "English",
  "duration": 124,
  "theatreName": "INOX · GVK One",
  "screenNumber": "Screen 2",
  "showTime": "2026-12-13T18:00:00.000Z",
  "ticketPrice": 340,
  "seatLayout": { "rows": 8, "seatsPerRow": 14, "aisleAfter": 7, "unavailableSeats": ["B5", "B6"] }
}
```

**201**

```json
{
  "success": true,
  "message": "Show created successfully.",
  "show": { "_id": "65f...", "movieName": "Midnight Protocol", "totalSeats": 110, "status": "scheduled" }
}
```

`totalSeats` is always derived from the layout minus unavailable seats.

---

### `PUT /shows/:id` — Admin only

Accepts any subset of the create fields plus `status` (`scheduled` / `cancelled` / `completed`).

Safeguards:
- **409** if the show time changes while active bookings exist.
- **409** if `status` becomes non-scheduled while active bookings exist.
- **409** if a layout change removes or marks unavailable a seat that is actively booked.

**200** returns the updated `show`.

---

### `DELETE /shows/:id` — Admin only

**200** when there are no active bookings. **409** when active bookings exist; cancel them first.

---

## Bookings

All booking routes require authentication. Guests receive **401**.

### `POST /bookings`

Atomically reserves 1–10 seats for the authenticated user.

**Body**

```json
{
  "showId": "65f...",
  "seatNumbers": ["A1", "A2"]
}
```

Rules:
- `showId` must be a valid ObjectId.
- `seatNumbers` must be a non-empty array of 1–10 valid labels.
- Labels are trimmed, uppercased and de-duplicated; a duplicated label in the same request is rejected with **400**.
- Booking is open only while `now < showTime - 15 minutes` and the show is `scheduled`.
- Layout-unavailable seats return **409**; seats already booked return **409**.

**201**

```json
{
  "success": true,
  "message": "Booking confirmed. Your seats are reserved.",
  "booking": {
    "bookingId": "BK-M8Z1QK-4F2A9C",
    "seats": ["A1", "A2"],
    "ticketPrice": 380,
    "totalAmount": 760,
    "bookingStatus": "active",
    "bookingDate": "2026-12-11T09:05:00.000Z",
    "show": {
      "_id": "65f...",
      "movieName": "The Last Horizon",
      "theatreName": "PVR ICON · Forum Mall",
      "screenNumber": "Screen 1",
      "showTime": "2026-12-12T14:30:00.000Z",
      "ticketPrice": 380
    },
    "bookingDeadline": "2026-12-12T14:15:00.000Z"
  }
}
```

The entire request is one MongoDB transaction. If any seat fails, nothing is written.

Errors: **400** validation/deadline, **404** show not found, **409** seat taken/unavailable, **503** transactions unsupported (non-replica-set database).

---

### `GET /bookings/my`

Authenticated. Grouped ticket history, newest first.

**Query:** `status=all|active|cancelled` (default `all`).

**200**

```json
{
  "success": true,
  "data": [
    {
      "bookingId": "BK-M8Z1QK-4F2A9C",
      "seats": ["A1", "A2"],
      "ticketPrice": 380,
      "totalAmount": 760,
      "bookingStatus": "active",
      "bookingDate": "2026-12-11T09:05:00.000Z",
      "bookedAt": "2026-12-11T09:05:00.000Z",
      "show": { "_id": "65f...", "movieName": "The Last Horizon" },
      "bookingDeadline": "2026-12-12T14:15:00.000Z",
      "canCancel": true
    }
  ],
  "summary": { "totalBookings": 1, "activeBookings": 1, "totalSpent": 760 }
}
```

`totalSpent` counts active bookings only.

---

### `GET /bookings/:bookingId`

Owner or administrator only.

**200**

```json
{
  "success": true,
  "booking": {
    "bookingId": "BK-M8Z1QK-4F2A9C",
    "seats": ["A1", "A2"],
    "totalAmount": 760,
    "bookingStatus": "active",
    "attendee": { "name": "Asha Rao", "email": "asha@example.com" },
    "show": { "movieName": "The Last Horizon", "showTime": "2026-12-12T14:30:00.000Z" },
    "bookingDeadline": "2026-12-12T14:15:00.000Z",
    "canCancel": true
  }
}
```

**403** if another normal user requests it; **404** if the booking id is unknown.

---

### `PATCH /bookings/:bookingId/cancel`

Owner or administrator. Cancels **every active seat** in the ticket group inside a transaction.

**200**

```json
{
  "success": true,
  "message": "Booking cancelled. Reserved seats have been released.",
  "booking": {
    "bookingId": "BK-M8Z1QK-4F2A9C",
    "seats": ["A1", "A2"],
    "bookingStatus": "cancelled",
    "cancelledAt": "2026-12-11T10:00:00.000Z",
    "canCancel": false
  }
}
```

Errors: **400** already cancelled or the show has started, **403** non-owner, **404** unknown booking.

Cancelled documents are retained. Because the unique index is partial (`bookingStatus: 'active'`), the seats immediately become bookable again.

---

## Users and profiles

### `GET /users/:id`

Owner or administrator. **200** returns the user plus `stats.activeBookings`. **403** for another user's profile.

### `PUT /users/:id`

Owner or administrator. All fields optional.

| Field | Rules |
| --- | --- |
| `name` | 2–80 chars |
| `email` | valid and unique |
| `phone` | valid phone format |
| `password` | 8–72 chars, complexity rules |
| `currentPassword` | required when a user changes their own password |

An administrator may set another user's password without `currentPassword`; a user changing their own password must supply it. Roles cannot be changed here.

### `DELETE /users/:id`

Owner or administrator. Historical bookings are retained. The last administrator cannot be deleted (**409**).

### `GET /users` — Admin only

Guests **401**, normal users **403**.

**Query:** `page`, `limit` (max 100), `search` (name/email/phone), `role=user|admin|all`.

**200**

```json
{
  "success": true,
  "data": [{ "_id": "65f...", "name": "Asha Rao", "email": "asha@example.com", "role": "user" }],
  "pagination": { "page": 1, "limit": 20, "total": 12, "pages": 1 }
}
```

Passwords are never included.

---

## Administration

All administrator routes require a valid admin token. Guests **401**, normal users **403**.

### `GET /admin/dashboard`

**200**

```json
{
  "success": true,
  "stats": {
    "totalUsers": 12,
    "totalAdmins": 1,
    "totalShows": 24,
    "upcomingShows": 20,
    "totalBookings": 8,
    "cancelledBookings": 2,
    "totalBookingValue": 6080,
    "totalAvailableSeats": 1760,
    "activeSeatReservations": 16,
    "upcomingShowSeatCapacity": 1800,
    "recentActivity": []
  }
}
```

`totalBookings` counts distinct active `bookingId` groups.

---

### `GET /admin/reports`

**200**

```json
{
  "success": true,
  "reports": {
    "summary": { "activeBookings": 8, "cancelledBookings": 2 },
    "revenueByDay": [{ "_id": "2026-12-11", "revenue": 1520, "seats": 4 }],
    "topMovies": [{ "_id": "The Last Horizon", "seats": 4, "revenue": 1520 }],
    "newUsersByDay": [{ "_id": "2026-12-11", "users": 3 }],
    "occupancy": [
      {
        "showId": "65f...",
        "movieName": "The Last Horizon",
        "theatreName": "PVR ICON · Forum Mall",
        "showTime": "2026-12-12T14:30:00.000Z",
        "totalSeats": 94,
        "bookedSeats": 4,
        "occupancyPercent": 4
      }
    ]
  }
}
```

---

### `GET /admin/bookings`

Grouped ticket list with joins to customer and show.

**Query:** `page`, `limit` (max 100), `status=active|cancelled|all`, `search` (booking ID, customer name/email, movie, theatre), `showId`.

**200**

```json
{
  "success": true,
  "data": [
    {
      "bookingId": "BK-M8Z1QK-4F2A9C",
      "userId": "65f...",
      "user": { "_id": "65f...", "name": "Asha Rao", "email": "asha@example.com", "role": "user" },
      "showId": "65f...",
      "show": { "movieName": "The Last Horizon", "theatreName": "PVR ICON · Forum Mall", "showTime": "2026-12-12T14:30:00.000Z" },
      "seats": ["A1", "A2"],
      "ticketPrice": 380,
      "totalAmount": 760,
      "bookingStatus": "active",
      "bookingDate": "2026-12-11T09:05:00.000Z",
      "bookingDeadline": "2026-12-12T14:15:00.000Z",
      "canCancel": true
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "pages": 1 }
}
```

---

## Error responses by scenario

| Scenario | Status | Example message |
| --- | --- | --- |
| Missing/invalid token | 401 | `Authentication required. Please log in.` |
| Expired token | 401 | `Session expired. Please log in again.` |
| Normal user on admin route | 403 | `Administrator access is required.` |
| Non-owner viewing/cancelling booking | 403 | `You are not allowed to view this booking.` |
| Invalid input | 400 | `Please correct the highlighted fields.` |
| Booking inside 15-minute window | 400 | `Booking closed: tickets cannot be booked within 15 minutes of the show.` |
| Cancelled show | 400 | `This show is not open for booking.` |
| Seat already booked | 409 | `Seat(s) A1 are already booked.` |
| Seat marked unavailable | 409 | `Seat E6 is unavailable and cannot be booked.` |
| Duplicate email | 409 | `An account with this email already exists.` |
| Show edit with active bookings | 409 | `The show time cannot be changed while active bookings exist.` |
| Unknown API route | 404 | `Route not found: GET /api/...` |
| Rate limit | 429 | `Too many requests. Please wait a few minutes and try again.` |
| Database unavailable | 503 | `Booking transactions require a MongoDB replica set. MongoDB Atlas provides this automatically.` |

---

## Validation summary

| Area | Rules |
| --- | --- |
| Registration | name 2–80; email valid/unique; password 8–72 with upper, lower and digit; optional phone |
| Login | email and password required |
| Show | future show time; price 1–100000; duration 1–600; rows 1–26; seats/row 1–30; unavailable labels must fit the layout |
| Booking | 1–10 seats; valid labels; no duplicates in the request; show scheduled and before the cutoff |
| Users | unique email; password complexity; own password change requires `currentPassword` |
| Pagination | `page >= 1`; `limit` 1–100 |
| IDs | 24-character hex ObjectId |

Unknown fields are not trusted for privilege changes (for example `role` during registration).
