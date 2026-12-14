/**
 * Integration test suite for the Movie Ticket Booking System.
 *
 * These tests run against an in-memory MongoDB replica set, which is required
 * because multi-seat booking uses real MongoDB transactions. The suite
 * never connects to the application's configured database.
 *
 * Run with: npm test
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = require('node:crypto').randomBytes(48).toString('hex');
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';

const { before, after, beforeEach, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let app;
let User;
let Show;
let Booking;
let replSet;

let admin;
let adminToken;
let user;
let userToken;
let secondUserToken;
let sequence = 0;

const futureDate = (minutesFromNow) => new Date(Date.now() + minutesFromNow * 60 * 1000);
const nextEmail = (prefix) => `${prefix}${++sequence}@cinevault.test`;

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function registerUser(overrides = {}) {
  const payload = {
    name: 'Test Customer',
    email: nextEmail('customer'),
    password: 'Password1',
    ...overrides
  };
  const response = await request(app).post('/api/auth/register').send(payload);
  assert.equal(response.status, 201, response.text);
  return { token: response.body.token, user: response.body.user, payload };
}

async function createAdminAccount() {
  const email = nextEmail('admin');
  const password = 'Aa1' + require('node:crypto').randomBytes(16).toString('hex');
  const account = await User.create({
    name: 'Test Administrator',
    email,
    password,
    role: 'admin'
  });
  const response = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(response.status, 200, response.text);
  return { user: account, token: response.body.token };
}

function showPayload(overrides = {}) {
  return {
    movieName: 'Integration Test Movie',
    description: 'A deterministic movie description used by the automated tests.',
    posterUrl: '/images/posters/last-horizon.svg',
    genre: 'Drama / Test',
    language: 'English',
    duration: 120,
    theatreName: 'Test Theatre',
    screenNumber: 'Screen 1',
    showTime: futureDate(180).toISOString(),
    ticketPrice: 250,
    seatLayout: { rows: 4, seatsPerRow: 6, aisleAfter: 3, unavailableSeats: ['D6'] },
    ...overrides
  };
}

async function createShow(overrides = {}) {
  return Show.create({
    movieName: 'Integration Test Movie',
    description: 'A deterministic movie description used by the automated tests.',
    genre: 'Drama / Test',
    language: 'English',
    duration: 120,
    theatreName: 'Test Theatre',
    screenNumber: 'Screen 1',
    showTime: futureDate(180),
    ticketPrice: 250,
    seatLayout: { rows: 4, seatsPerRow: 6, aisleAfter: 3, unavailableSeats: ['D6'] },
    status: 'scheduled',
    createdBy: admin.user._id,
    ...overrides
  });
}

async function bookSeats({ showId, seats, token = userToken }) {
  return request(app)
    .post('/api/bookings')
    .set(auth(token))
    .send({ showId, seatNumbers: seats });
}

before(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' }
  });
  await mongoose.connect(replSet.getUri('cinevault_integration'));
  app = require('../app');
  User = require('../models/User');
  Show = require('../models/Show');
  Booking = require('../models/Booking');
  await Promise.all([User.init(), Show.init(), Booking.init()]);
});

after(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

beforeEach(async () => {
  await Promise.all([Booking.deleteMany({}), Show.deleteMany({}), User.deleteMany({})]);
  admin = await createAdminAccount();
  adminToken = admin.token;
  user = await registerUser();
  userToken = user.token;
  const second = await registerUser({ name: 'Second Customer', email: nextEmail('second') });
  secondUserToken = second.token;
});

describe('Checkpoint 2 and 3 - registration, login and JWT', () => {
  test('registers a user, hashes the password and ignores role escalation', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Escalation Attempt',
        email: nextEmail('escalate'),
        password: 'Password1',
        role: 'admin'
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.user.role, 'user');
    assert.equal(response.body.user.password, undefined);
    assert.ok(response.body.token);

    const stored = await User.findOne({ email: response.body.user.email }).select('+password');
    assert.ok(stored.password);
    assert.notEqual(stored.password, 'Password1');
    assert.match(stored.password, /^\$2[aby]\$/);

    const cookie = response.headers['set-cookie'].join(';');
    assert.match(cookie, /token=/);
    assert.match(cookie, /HttpOnly/i);
  });

  test('rejects duplicate email addresses with 409', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Duplicate User',
        email: user.user.email,
        password: 'Password1'
      });

    assert.equal(response.status, 409);
  });

  test('rejects weak registration input with field-level errors', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    assert.equal(response.status, 400);
    assert.ok(Array.isArray(response.body.errors));
    assert.ok(response.body.errors.length >= 2);
  });

  test('logs in with valid credentials and rejects a wrong password', async () => {
    const good = await request(app)
      .post('/api/auth/login')
      .send({ email: user.user.email, password: 'Password1' });
    assert.equal(good.status, 200);
    assert.ok(good.body.token);

    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: user.user.email, password: 'WrongPassword1' });
    assert.equal(bad.status, 401);
  });

  test('returns 401 without a token and the current user with a bearer token', async () => {
    const anonymous = await request(app).get('/api/auth/me');
    assert.equal(anonymous.status, 401);

    const me = await request(app).get('/api/auth/me').set(auth(userToken));
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, user.user.email);
  });

  test('logout clears the authentication cookie', async () => {
    const response = await request(app).post('/api/auth/logout').set(auth(userToken));
    assert.equal(response.status, 200);
    assert.match(response.headers['set-cookie'].join(';'), /token=;/);
  });
});

describe('Checkpoint 4 - Access Rule (401 guests, 403 normal users, admin allowed)', () => {
  test('guests receive 401 for show creation', async () => {
    const response = await request(app).post('/api/shows').send(showPayload());
    assert.equal(response.status, 401);
  });

  test('normal users receive 403 for show creation, update and deletion', async () => {
    const create = await request(app).post('/api/shows').set(auth(userToken)).send(showPayload());
    assert.equal(create.status, 403);

    const show = await createShow();
    const update = await request(app)
      .put(`/api/shows/${show._id}`)
      .set(auth(userToken))
      .send({ ticketPrice: 999 });
    assert.equal(update.status, 403);

    const remove = await request(app).delete(`/api/shows/${show._id}`).set(auth(userToken));
    assert.equal(remove.status, 403);
  });

  test('administrators can create, update and delete shows', async () => {
    const create = await request(app)
      .post('/api/shows')
      .set(auth(adminToken))
      .send(showPayload());

    assert.equal(create.status, 201);
    assert.equal(create.body.show.totalSeats, 23); // 4 x 6 minus 1 unavailable
    assert.equal(String(create.body.show.createdBy), String(admin.user._id));

    const update = await request(app)
      .put(`/api/shows/${create.body.show._id}`)
      .set(auth(adminToken))
      .send({
        ticketPrice: 375,
        movieName: 'Updated Test Movie',
        seatLayout: { rows: 4, seatsPerRow: 6, aisleAfter: 3, unavailableSeats: ['D6', 'C2'] }
      });
    assert.equal(update.status, 200);
    assert.equal(update.body.show.ticketPrice, 375);
    assert.equal(update.body.show.movieName, 'Updated Test Movie');
    assert.equal(update.body.show.totalSeats, 22);

    const remove = await request(app)
      .delete(`/api/shows/${create.body.show._id}`)
      .set(auth(adminToken));
    assert.equal(remove.status, 200);

    const missing = await Show.findById(create.body.show._id);
    assert.equal(missing, null);
  });

  test('administrator endpoints protect guests with 401 and users with 403', async () => {
    const guestDashboard = await request(app).get('/api/admin/dashboard');
    assert.equal(guestDashboard.status, 401);

    const userDashboard = await request(app).get('/api/admin/dashboard').set(auth(userToken));
    assert.equal(userDashboard.status, 403);

    const adminDashboard = await request(app).get('/api/admin/dashboard').set(auth(adminToken));
    assert.equal(adminDashboard.status, 200);
    assert.ok(adminDashboard.body.stats);
  });

  test('only administrators can enumerate users, and role filtering works', async () => {
    const denied = await request(app).get('/api/admin/users').set(auth(userToken));
    assert.equal(denied.status, 403);

    const all = await request(app).get('/api/admin/users').set(auth(adminToken));
    assert.equal(all.status, 200);
    assert.ok(all.body.pagination.total >= 3);

    const onlyAdmins = await request(app)
      .get('/api/admin/users?role=admin')
      .set(auth(adminToken));
    assert.equal(onlyAdmins.status, 200);
    assert.equal(onlyAdmins.body.data.length, 1);
    assert.equal(onlyAdmins.body.data[0].role, 'admin');
  });
});

describe('Checkpoint 5 - show discovery, layouts and lifecycle', () => {
  test('public listing excludes past and cancelled shows unless explicitly requested', async () => {
    const future = await createShow({ movieName: 'Future Scheduled' });
    await createShow({ movieName: 'Past Scheduled', showTime: futureDate(-60) });
    await createShow({ movieName: 'Future Cancelled', status: 'cancelled' });

    const publicList = await request(app).get('/api/shows');
    assert.equal(publicList.status, 200);
    const titles = publicList.body.data.map((show) => show.movieName);
    assert.deepEqual(titles, ['Future Scheduled']);

    const includingPast = await request(app).get('/api/shows?includePast=true');
    assert.equal(includingPast.status, 200);
    assert.equal(includingPast.body.data.length, 3);
    assert.ok(includingPast.body.data.some((show) => show._id === String(future._id)));
  });

  test('supports search and genre filters and returns a single show', async () => {
    await createShow({ movieName: 'Unique Nebula', genre: 'Sci-Fi / Adventure' });
    await createShow({ movieName: 'Quiet Drama', genre: 'Drama' });

    const search = await request(app).get('/api/shows?search=Nebula');
    assert.equal(search.status, 200);
    assert.equal(search.body.data.length, 1);

    const genre = await request(app).get('/api/shows?genre=sci-fi');
    assert.equal(genre.status, 200);
    assert.equal(genre.body.data.length, 1);
    assert.equal(genre.body.data[0].movieName, 'Unique Nebula');

    const detail = await request(app).get(`/api/shows/${search.body.data[0]._id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.show.availableSeats, 23);

    const badId = await request(app).get('/api/shows/not-a-mongo-id');
    assert.equal(badId.status, 400);
    const missing = await request(app).get(`/api/shows/${new mongoose.Types.ObjectId()}`);
    assert.equal(missing.status, 404);
  });

  test('validates show input and derives total seats from the layout', async () => {
    const invalid = await request(app)
      .post('/api/shows')
      .set(auth(adminToken))
      .send(showPayload({ showTime: futureDate(-5).toISOString() }));
    assert.equal(invalid.status, 400);

    const invalidLayout = await request(app)
      .post('/api/shows')
      .set(auth(adminToken))
      .send(showPayload({ seatLayout: { rows: 0, seatsPerRow: 6 } }));
    assert.equal(invalidLayout.status, 400);

    const twoSeatsUnavailable = await createShow({
      seatLayout: { rows: 2, seatsPerRow: 5, aisleAfter: 2, unavailableSeats: ['A1', 'B5'] }
    });
    assert.equal(twoSeatsUnavailable.totalSeats, 8);
  });

  test('accepts non-English movie languages without text-index language conflicts', async () => {
    const show = await createShow({ movieName: 'Telugu Feature', language: 'Telugu' });
    assert.equal(show.language, 'Telugu');

    const detail = await request(app).get(`/api/shows/${show._id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.show.language, 'Telugu');
  });

  test('returns a complete seat map including booked and unavailable seats', async () => {
    const show = await createShow();
    const booking = await bookSeats({ showId: show._id, seats: ['A1', 'A2'] });
    assert.equal(booking.status, 201);

    const seats = await request(app).get(`/api/shows/${show._id}/seats`);
    assert.equal(seats.status, 200);
    assert.equal(seats.body.seats.length, 4);
    const flatSeats = seats.body.seats.flatMap((row) => row.seats);
    assert.equal(flatSeats.find((seat) => seat.seatNumber === 'A1').status, 'booked');
    assert.equal(flatSeats.find((seat) => seat.seatNumber === 'A2').status, 'booked');
    assert.equal(flatSeats.find((seat) => seat.seatNumber === 'D6').status, 'unavailable');
    assert.equal(flatSeats.find((seat) => seat.seatNumber === 'A6').status, 'available');
    assert.equal(seats.body.availableSeats, 21);
    assert.equal(seats.body.bookingOpen, true);
  });

  test('cannot change show time while active bookings exist', async () => {
    const show = await createShow();
    const booking = await bookSeats({ showId: show._id, seats: ['B2'] });
    assert.equal(booking.status, 201);

    const changeTime = await request(app)
      .put(`/api/shows/${show._id}`)
      .set(auth(adminToken))
      .send({ showTime: futureDate(300).toISOString() });
    assert.equal(changeTime.status, 409);

    const cancelStatus = await request(app)
      .put(`/api/shows/${show._id}`)
      .set(auth(adminToken))
      .send({ status: 'cancelled' });
    assert.equal(cancelStatus.status, 409);

    const deleteShow = await request(app)
      .delete(`/api/shows/${show._id}`)
      .set(auth(adminToken));
    assert.equal(deleteShow.status, 409);
  });
});

describe('Checkpoint 5 and 6 - atomic booking, Data Rule and ownership', () => {
  test('books multiple seats atomically under one booking ID', async () => {
    const show = await createShow();
    const response = await bookSeats({ showId: show._id, seats: ['A1', 'A2', 'B1'] });

    assert.equal(response.status, 201);
    assert.equal(response.body.booking.seats.length, 3);
    assert.equal(response.body.booking.totalAmount, 750);
    assert.ok(response.body.booking.bookingId);

    const stored = await Booking.find({ showId: show._id });
    assert.equal(stored.length, 3);
    assert.equal(new Set(stored.map((item) => item.bookingId)).size, 1);
    assert.ok(stored.every((item) => item.bookingStatus === 'active'));
  });

  test('rejects duplicate seats, invalid seats, unavailable seats and too many seats', async () => {
    const show = await createShow();

    const duplicatePayload = await bookSeats({ showId: show._id, seats: ['A1', 'A1'] });
    assert.equal(duplicatePayload.status, 400);

    const outOfRange = await bookSeats({ showId: show._id, seats: ['Z1'] });
    assert.equal(outOfRange.status, 400);

    const unavailable = await bookSeats({ showId: show._id, seats: ['D6'] });
    assert.equal(unavailable.status, 409);

    const tooMany = await bookSeats({
      showId: show._id,
      seats: ['A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5', 'C1']
    });
    assert.equal(tooMany.status, 400);
  });

  test('returns 409 when a seat is already booked', async () => {
    const show = await createShow();
    const first = await bookSeats({ showId: show._id, seats: ['C2'] });
    assert.equal(first.status, 201);

    const duplicate = await bookSeats({ showId: show._id, seats: ['C2'] });
    assert.equal(duplicate.status, 409);
    assert.match(duplicate.body.message, /already booked/i);
  });

  test('rolls back the whole multi-seat request when one seat is taken', async () => {
    const show = await createShow();
    assert.equal((await bookSeats({ showId: show._id, seats: ['C3'] })).status, 201);

    const conflicting = await bookSeats({ showId: show._id, seats: ['C3', 'C4'] });
    assert.equal(conflicting.status, 409);

    const c4 = await Booking.countDocuments({
      showId: show._id,
      seatNumber: 'C4',
      bookingStatus: 'active'
    });
    assert.equal(c4, 0);
  });

  test('serialises simultaneous requests for the same seat with the unique index', async () => {
    const show = await createShow();

    const [first, second] = await Promise.all([
      bookSeats({ showId: show._id, seats: ['D1'], token: userToken }),
      bookSeats({ showId: show._id, seats: ['D1'], token: secondUserToken })
    ]);

    const statuses = [first.status, second.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const active = await Booking.countDocuments({
      showId: show._id,
      seatNumber: 'D1',
      bookingStatus: 'active'
    });
    assert.equal(active, 1);
  });

  test('rejects concurrent overlapping multi-seat requests without partial writes', async () => {
    const show = await createShow();

    const requests = [
      { seats: ['A1', 'A2'], token: userToken },
      { seats: ['A2', 'A3'], token: secondUserToken }
    ];
    const [first, second] = await Promise.all(
      requests.map(({ seats, token }) => bookSeats({ showId: show._id, seats, token }))
    );
    const responses = [first, second];

    // The overlapping seat A2 must let exactly one transaction commit.
    responses.forEach((response) => {
      assert.ok([201, 409].includes(response.status), `Unexpected status ${response.status}`);
    });
    assert.equal(responses.filter((response) => response.status === 201).length, 1);
    assert.equal(responses.filter((response) => response.status === 409).length, 1);

    const active = await Booking.find({
      showId: show._id,
      bookingStatus: 'active',
      seatNumber: { $in: ['A1', 'A2', 'A3'] }
    }).lean();
    const activeSeats = new Set(active.map((booking) => booking.seatNumber));

    // Identify the winner from its response, then prove the winner wrote every
    // seat it requested and the loser wrote nothing. This is the atomicity
    // guarantee: a transaction is committed as a whole or not at all.
    const winnerIndex = responses.findIndex((response) => response.status === 201);
    const winnerSeats = requests[winnerIndex].seats;
    const loserSeats = requests[1 - winnerIndex].seats;

    assert.deepEqual(
      [...activeSeats].sort(),
      [...winnerSeats].sort(),
      'Only the winning transaction may be present in the database'
    );
    loserSeats
      .filter((seat) => !winnerSeats.includes(seat))
      .forEach((seat) => assert.ok(!activeSeats.has(seat), `${seat} leaked from the losing request`));

    const groups = await Booking.distinct('bookingId', {
      showId: show._id,
      bookingStatus: 'active'
    });
    assert.equal(groups.length, 1);
  });

  test('enforces booking ownership for viewing and cancellation', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['B4'] });
    assert.equal(created.status, 201);
    const bookingId = created.body.booking.bookingId;

    const owner = await request(app).get(`/api/bookings/${bookingId}`).set(auth(userToken));
    assert.equal(owner.status, 200);
    assert.equal(owner.body.booking.attendee.email, user.user.email);

    const stranger = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set(auth(secondUserToken));
    assert.equal(stranger.status, 403);

    const strangerCancel = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(auth(secondUserToken));
    assert.equal(strangerCancel.status, 403);

    const adminView = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set(auth(adminToken));
    assert.equal(adminView.status, 200);
  });

  test('cancels a whole ticket group, retains history and releases seats for rebooking', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['A4', 'A5'] });
    assert.equal(created.status, 201);
    const bookingId = created.body.booking.bookingId;

    const cancelled = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(auth(userToken));
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.booking.bookingStatus, 'cancelled');

    const active = await Booking.countDocuments({ bookingId, bookingStatus: 'active' });
    assert.equal(active, 0);
    const history = await Booking.countDocuments({ bookingId, bookingStatus: 'cancelled' });
    assert.equal(history, 2);

    const secondCancel = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(auth(userToken));
    assert.equal(secondCancel.status, 400);

    const rebook = await bookSeats({ showId: show._id, seats: ['A4', 'A5'] });
    assert.equal(rebook.status, 201);
  });

  test('refuses cancellation after the show has started', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['B5'] });
    assert.equal(created.status, 201);

    await Show.updateOne({ _id: show._id }, { $set: { showTime: futureDate(-1) } });
    const cancelled = await request(app)
      .patch(`/api/bookings/${created.body.booking.bookingId}/cancel`)
      .set(auth(userToken));
    assert.equal(cancelled.status, 400);
  });

  test('returns booking history and a correct summary', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['C5', 'C6'] });
    assert.equal(created.status, 201);
    const second = await bookSeats({ showId: show._id, seats: ['B6'] });
    assert.equal(second.status, 201);
    await request(app)
      .patch(`/api/bookings/${second.body.booking.bookingId}/cancel`)
      .set(auth(userToken));

    const history = await request(app).get('/api/bookings/my').set(auth(userToken));
    assert.equal(history.status, 200);
    assert.equal(history.body.summary.totalBookings, 2);
    assert.equal(history.body.summary.activeBookings, 1);
    assert.equal(history.body.summary.totalSpent, 500);

    const activeOnly = await request(app).get('/api/bookings/my?status=active').set(auth(userToken));
    assert.equal(activeOnly.body.data.length, 1);
    assert.equal(activeOnly.body.data[0].bookingStatus, 'active');
  });
});

describe('Checkpoint 5 - Limit Rule (15-minute server-time cutoff)', () => {
  test('allows booking when more than 15 minutes remain', async () => {
    const show = await createShow({ showTime: futureDate(16) });
    const response = await bookSeats({ showId: show._id, seats: ['A1'] });
    assert.equal(response.status, 201);
  });

  test('rejects booking at exactly 15 minutes before showtime', async () => {
    const show = await createShow({ showTime: futureDate(15) });
    const response = await bookSeats({ showId: show._id, seats: ['A1'] });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /15 minutes/i);
  });

  test('rejects booking inside the 15-minute window', async () => {
    const show = await createShow({ showTime: futureDate(10) });
    const response = await bookSeats({ showId: show._id, seats: ['A1'] });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /15 minutes/i);
  });

  test('rejects booking for non-scheduled shows', async () => {
    const cancelled = await createShow({ status: 'cancelled' });
    const response = await bookSeats({ showId: cancelled._id, seats: ['A1'] });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /not open for booking/i);
  });

  test('reports the deadline and open state through the seat endpoint', async () => {
    const openShow = await createShow({ showTime: futureDate(60) });
    const open = await request(app).get(`/api/shows/${openShow._id}/seats`);
    assert.equal(open.status, 200);
    assert.equal(open.body.bookingOpen, true);
    assert.ok(open.body.bookingDeadline);

    const closedShow = await createShow({ showTime: futureDate(5) });
    const closed = await request(app).get(`/api/shows/${closedShow._id}/seats`);
    assert.equal(closed.status, 200);
    assert.equal(closed.body.bookingOpen, false);
    assert.match(closed.body.bookingMessage, /15 minutes/i);
  });
});

describe('Checkpoint 5 and 6 - administrator reporting and safeguards', () => {
  test('returns dashboard statistics and reports', async () => {
    const show = await createShow();
    await bookSeats({ showId: show._id, seats: ['A1', 'A2'] });

    const dashboard = await request(app).get('/api/admin/dashboard').set(auth(adminToken));
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.body.stats.totalBookings, 1);
    assert.equal(dashboard.body.stats.activeSeatReservations, 2);
    assert.equal(dashboard.body.stats.totalBookingValue, 500);

    const reports = await request(app).get('/api/admin/reports').set(auth(adminToken));
    assert.equal(reports.status, 200);
    assert.ok(Array.isArray(reports.body.reports.topMovies));
    assert.ok(reports.body.reports.occupancy.length >= 1);
  });

  test('lists and searches grouped bookings with customer and show details', async () => {
    const show = await createShow({ movieName: 'Report Search Movie' });
    const created = await bookSeats({ showId: show._id, seats: ['A1', 'A2'] });
    assert.equal(created.status, 201);

    const list = await request(app)
      .get('/api/admin/bookings?search=Report Search')
      .set(auth(adminToken));
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.data[0].seats.length, 2);
    assert.equal(list.body.data[0].user.email, user.user.email);
    assert.equal(list.body.data[0].show.movieName, 'Report Search Movie');

    const byId = await request(app)
      .get(`/api/admin/bookings?search=${encodeURIComponent(created.body.booking.bookingId)}`)
      .set(auth(adminToken));
    assert.equal(byId.status, 200);
    assert.equal(byId.body.data.length, 1);
  });

  test('allows an administrator to cancel a customer booking', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['A6'] });
    assert.equal(created.status, 201);

    const cancelled = await request(app)
      .patch(`/api/bookings/${created.body.booking.bookingId}/cancel`)
      .set(auth(adminToken));
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.booking.bookingStatus, 'cancelled');
  });

  test('prevents deleting the only administrator account', async () => {
    const response = await request(app)
      .delete(`/api/users/${admin.user._id}`)
      .set(auth(adminToken));
    assert.equal(response.status, 409);
  });

  test('can delete a normal account while retaining historical bookings', async () => {
    const show = await createShow();
    const created = await bookSeats({ showId: show._id, seats: ['A3'] });
    assert.equal(created.status, 201);

    const deleted = await request(app)
      .delete(`/api/users/${user.user._id}`)
      .set(auth(adminToken));
    assert.equal(deleted.status, 200);

    const bookingStillExists = await Booking.countDocuments({
      bookingId: created.body.booking.bookingId
    });
    assert.equal(bookingStillExists, 1);
  });

  test('rejects unknown API routes with JSON 404 responses', async () => {
    const response = await request(app).get('/api/does-not-exist');
    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });
});

describe('Additional frontend and database safeguards', () => {
  test('health, invalid token, hidden secrets and profile ownership', async () => {
    const health = await request(app).get('/api/health').expect(200);
    assert.equal(health.body.database, 'connected');
    await request(app).get('/.env').expect(404);
    await request(app).get('/api/auth/me').set(auth('not.a.token')).expect(401);
    const path = '/api/users/' + user.user._id;
    await request(app).get(path).set(auth(secondUserToken)).expect(403);
    await request(app).put(path).set(auth(secondUserToken)).send({ name: 'Other' }).expect(403);
    const updated = await request(app).put(path).set(auth(userToken)).send({ name: 'Updated Customer' }).expect(200);
    assert.equal(updated.body.user.name, 'Updated Customer');
    assert.equal(updated.body.user.role, 'user');
  });

  test('database rejects a direct duplicate even without an API pre-check', async () => {
    const show = await createShow();
    await bookSeats({ showId: show._id, seats: ['A1'] }).then(r => assert.equal(r.status, 201));
    const record = await Booking.findOne({ showId: show._id }).lean();
    delete record._id;
    await assert.rejects(Booking.collection.insertOne(record), { code: 11000 });
  });

  test('deleting a show while booking never leaves an orphan seat', async () => {
    const show = await createShow();
    const [purchase, removal] = await Promise.all([
      bookSeats({ showId: show._id, seats: ['A1'] }),
      request(app).delete('/api/shows/' + show._id).set(auth(adminToken))
    ]);
    assert.ok([[201,409],[404,200]].some(([a,b]) => purchase.status === a && removal.status === b),
      JSON.stringify([purchase.status, removal.status]));
    assert.equal(await Booking.countDocuments({ showId: show._id }), Number(Boolean(await Show.exists({ _id: show._id }))));
  });

  test('allows same-origin requests on deployed hosts and rejects untrusted cross-origin requests', async () => {
    const sameOrigin = await request(app)
      .get('/api/health')
      .set('Host', 'cinevault-demo.vercel.app')
      .set('Origin', 'https://cinevault-demo.vercel.app');
    assert.equal(sameOrigin.status, 200);
    assert.equal(sameOrigin.headers['access-control-allow-origin'], 'https://cinevault-demo.vercel.app');

    const crossOrigin = await request(app)
      .get('/api/health')
      .set('Host', 'cinevault-demo.vercel.app')
      .set('Origin', 'https://untrusted.example.com');
    assert.equal(crossOrigin.status, 403);
    assert.equal(crossOrigin.body.message, 'Origin is not allowed by CORS.');
  });
});
