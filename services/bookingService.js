const mongoose = require('mongoose');
const Show = require('../models/Show');
const Booking = require('../models/Booking');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const {
  isBookingOpen,
  bookingStatusMessage,
  getBookingDeadline,
  normalizeSeatList,
  normalizeSeatNumber,
  isValidSeatLabel,
  buildSeatLabels,
  buildSeatMap
} = require('../utils/seats');
const { createBookingId, groupBookings, showSummary } = require('../utils/bookings');

/**
 * Varun Kumar (252U1R7094) - Data Rule and Mokshith (252U1R7074) - Limit Rule.
 *
 * Multi-seat booking is performed inside a MongoDB transaction. The unique
 * partial index on (showId, seatNumber) is the authoritative concurrency guard,
 * so even two simultaneous requests cannot both reserve the same seat.
 */
async function createBooking({ userId, showId, seatNumbers }) {
  const normalizedSeats = normalizeSeatList(seatNumbers);

  if (!normalizedSeats.length) {
    throw new ApiError(400, 'Select at least one seat.');
  }
  if (normalizedSeats.length > 10) {
    throw new ApiError(400, 'A maximum of 10 seats can be booked at once.');
  }

  const groupId = createBookingId();
  const session = await mongoose.startSession();
  let firstBooking, bookedShow;

  try {
    await session.withTransaction(
      async () => {
        const show = await Show.findById(showId).session(session);
        if (!show) throw new ApiError(404, 'Show not found.');

        // Version the show in this transaction to conflict with concurrent edits and deletion.
        await Show.updateOne({ _id: showId }, { $inc: { __v: 1 } }, { session, timestamps: false });
        const now = new Date();
        if (!isBookingOpen(show, now)) {
          throw new ApiError(400, bookingStatusMessage(show, now));
        }

        const unavailable = new Set(normalizeSeatList(show.seatLayout.unavailableSeats || []));
        for (const seat of normalizedSeats) {
          if (!isValidSeatLabel(seat, show.seatLayout)) {
            throw new ApiError(400, `Seat ${seat} does not exist in this auditorium.`);
          }
          if (unavailable.has(seat)) {
            throw new ApiError(409, `Seat ${seat} is unavailable and cannot be booked.`);
          }
        }

        // Friendly pre-check. The unique index remains the true race-condition guard.
        const alreadyBooked = await Booking.find({
          showId,
          bookingStatus: 'active',
          seatNumber: { $in: normalizedSeats }
        })
          .session(session)
          .select('seatNumber')
          .lean();

        if (alreadyBooked.length) {
          throw new ApiError(
            409,
            `Seat(s) ${alreadyBooked.map((b) => b.seatNumber).join(', ')} are already booked.`,
            alreadyBooked.map((b) => ({
              field: 'seatNumbers',
              message: `${b.seatNumber} is already booked`
            }))
          );
        }

        const documents = normalizedSeats.map((seatNumber) => ({
          bookingId: groupId,
          userId,
          showId,
          seatNumber,
          ticketPrice: show.ticketPrice,
          bookingStatus: 'active',
          bookingDate: now
        }));

        const inserted = await Booking.create(documents, { session, ordered: true });
        firstBooking = inserted[0];
        bookedShow = show;

        return inserted;
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' }
      }
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;

    // 11000 is a duplicate key. 112 is a write conflict between concurrent
    // transactions; the driver may surface it if automatic retry is exhausted.
    if (error.code === 11000) {
      throw new ApiError(409, 'One or more selected seats were just booked by another user. Please choose other seats.');
    }
    if (error.code === 112) {
      throw new ApiError(409, 'Another booking is being confirmed for these seats. Please refresh and try again.');
    }

    const message = String(error.message || '');
    if (message.includes('Transaction numbers are only allowed') || error.code === 20) {
      throw new ApiError(
        503,
        'Booking transactions require a MongoDB replica set. MongoDB Atlas provides this automatically.'
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }

  const show = bookedShow;
  return {
    bookingId: groupId,
    seats: normalizedSeats,
    ticketPrice: show.ticketPrice,
    totalAmount: show.ticketPrice * normalizedSeats.length,
    bookingStatus: 'active',
    bookingDate: firstBooking?.bookingDate || new Date(),
    show: showSummary(show),
    bookingDeadline: getBookingDeadline(show.showTime)
  };
}

/** Get one ticket group with ownership/role checks. */
async function getBookingGroup({ bookingId, user }) {
  const bookings = await Booking.find({ bookingId }).sort({ seatNumber: 1 }).lean();
  if (!bookings.length) throw new ApiError(404, 'Booking not found.');

  const ownerId = bookings[0].userId.toString();
  if (user.role !== 'admin' && ownerId !== user._id.toString()) {
    throw new ApiError(403, 'You are not allowed to view this booking.');
  }

  const [show, attendee] = await Promise.all([
    Show.findById(bookings[0].showId).lean(),
    User.findById(bookings[0].userId)
      .select('name email')
      .lean()
  ]);
  const group = groupBookings(bookings)[0];
  return {
    ...group,
    attendee: attendee ? { name: attendee.name, email: attendee.email } : null,
    show: showSummary(show),
    bookingDeadline: show ? getBookingDeadline(show.showTime) : null,
    canCancel: Boolean(show && show.showTime > new Date() && group.bookingStatus === 'active')
  };
}

/** Cancel every active seat in one ticket group atomically. */
async function cancelBookingGroup({ bookingId, user }) {
  const session = await mongoose.startSession();
  let show = null;

  try {
    await session.withTransaction(async () => {
      const bookings = await Booking.find({ bookingId }).session(session);
      if (!bookings.length) throw new ApiError(404, 'Booking not found.');

      const ownerId = bookings[0].userId.toString();
      if (user.role !== 'admin' && ownerId !== user._id.toString()) {
        throw new ApiError(403, 'You are not allowed to cancel this booking.');
      }

      if (bookings.every((b) => b.bookingStatus === 'cancelled')) {
        throw new ApiError(400, 'This booking has already been cancelled.');
      }

      show = await Show.findById(bookings[0].showId).session(session);
      if (!show) throw new ApiError(404, 'The show for this booking no longer exists.');
      if (new Date(show.showTime).getTime() <= Date.now()) {
        throw new ApiError(400, 'Bookings cannot be cancelled after the show has started.');
      }

      await Booking.updateMany(
        { bookingId, bookingStatus: 'active' },
        { $set: { bookingStatus: 'cancelled', cancelledAt: new Date() } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  const bookings = await Booking.find({ bookingId }).sort({ seatNumber: 1 }).lean();
  const group = groupBookings(bookings)[0];
  return {
    ...group,
    show: showSummary(show),
    bookingDeadline: show ? getBookingDeadline(show.showTime) : null,
    canCancel: false
  };
}

/**
 * Complete seat-state endpoint. Public so the seat page can update frequently;
 * no user or booking details are exposed.
 */
async function getSeatAvailability(showId) {
  const show = await Show.findById(showId).lean();
  if (!show) throw new ApiError(404, 'Show not found.');

  const booked = await Booking.find({ showId, bookingStatus: 'active' })
    .select('seatNumber')
    .lean();
  const bookedSeats = booked.map((b) => b.seatNumber);
  const unavailableSeats = normalizeSeatList(show.seatLayout.unavailableSeats || []);
  const seatMap = buildSeatMap(show, bookedSeats);
  const totalBookable = buildSeatLabels(show.seatLayout).filter(
    (seat) => !unavailableSeats.includes(seat)
  ).length;

  return {
    show: {
      ...showSummary(show),
      screenNumber: show.screenNumber,
      status: show.status,
      totalSeats: show.totalSeats,
      seatLayout: show.seatLayout
    },
    seats: seatMap,
    bookedSeats,
    unavailableSeats,
    totalSeats: show.totalSeats,
    totalBookable,
    availableSeats: Math.max(totalBookable - bookedSeats.length, 0),
    bookingDeadline: getBookingDeadline(show.showTime),
    bookingOpen: isBookingOpen(show),
    bookingMessage: isBookingOpen(show) ? 'Booking open' : bookingStatusMessage(show)
  };
}

/** Prevent a layout edit from orphaning seats that are already reserved. */
async function assertLayoutPreservesActiveBookings(showId, layout) {
  const active = await Booking.find({ showId, bookingStatus: 'active' })
    .select('seatNumber')
    .lean();
  if (!active.length) return;

  const invalid = active
    .map((booking) => normalizeSeatNumber(booking.seatNumber))
    .filter((seat) => !isValidSeatLabel(seat, layout));
  if (invalid.length) {
    throw new ApiError(
      409,
      `Cannot change this seat layout while active bookings exist for: ${invalid.join(', ')}.`
    );
  }
}

module.exports = {
  createBooking,
  getBookingGroup,
  cancelBookingGroup,
  getSeatAvailability,
  assertLayoutPreservesActiveBookings
};
