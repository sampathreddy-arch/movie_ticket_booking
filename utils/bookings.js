const crypto = require('crypto');

/** Create one human-readable ID shared by every seat in a ticket purchase. */
function createBookingId() {
  const time = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BK-${time}-${random}`;
}

/** Convert flat booking documents into a ticket-level view. */
function groupBookings(bookings) {
  const groups = new Map();

  for (const booking of bookings) {
    const key = booking.bookingId;
    if (!groups.has(key)) {
      groups.set(key, {
        bookingId: key,
        userId: booking.userId,
        showId: booking.showId,
        seats: [],
        ticketPrice: booking.ticketPrice,
        totalAmount: 0,
        bookingStatus: booking.bookingStatus,
        bookingDate: booking.bookingDate || booking.createdAt,
        cancelledAt: booking.cancelledAt || null,
        createdAt: booking.createdAt,
        updatedAt: booking.updatedAt
      });
    }

    const group = groups.get(key);
    group.seats.push(booking.seatNumber);
    group.totalAmount += booking.ticketPrice;
    if (booking.bookingStatus === 'active') group.bookingStatus = 'active';
  }

  return [...groups.values()].map((group) => ({
    ...group,
    seats: group.seats.sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    )
  }));
}

function showSummary(show) {
  if (!show) return null;
  return {
    _id: show._id,
    movieName: show.movieName,
    posterUrl: show.posterUrl,
    genre: show.genre,
    language: show.language,
    duration: show.duration,
    theatreName: show.theatreName,
    screenNumber: show.screenNumber,
    showTime: show.showTime,
    ticketPrice: show.ticketPrice
  };
}

module.exports = { createBookingId, groupBookings, showSummary };
