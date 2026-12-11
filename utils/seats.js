/**
 * Seat utilities shared by show, booking and admin controllers.
 * Seat labels look like A1, A2, B1 ... and are generated from the show layout.
 */
const BOOKING_CUTOFF_MINUTES = 15;

function rowLetter(index) {
  return String.fromCharCode(65 + index);
}

function buildSeatLabels(layout) {
  const rows = Number(layout?.rows || 0);
  const seatsPerRow = Number(layout?.seatsPerRow || 0);
  const labels = [];

  for (let row = 0; row < rows; row += 1) {
    for (let seat = 1; seat <= seatsPerRow; seat += 1) {
      labels.push(`${rowLetter(row)}${seat}`);
    }
  }
  return labels;
}

function normalizeSeatNumber(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeSeatList(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(normalizeSeatNumber).filter(Boolean))];
}

function isValidSeatLabel(label, layout) {
  const match = /^([A-Z])([1-9]\d?)$/.exec(normalizeSeatNumber(label));
  if (!match) return false;
  const row = match[1].charCodeAt(0) - 65;
  const seat = Number(match[2]);
  return row >= 0 && row < Number(layout.rows) && seat >= 1 && seat <= Number(layout.seatsPerRow);
}

function getBookingDeadline(showTime) {
  return new Date(new Date(showTime).getTime() - BOOKING_CUTOFF_MINUTES * 60 * 1000);
}

/**
 * Booking is open only while server now is strictly before the deadline.
 * At exactly 15 minutes before showtime, the window has closed.
 */
function isBookingOpen(show, now = new Date()) {
  if (!show || show.status !== 'scheduled') return false;
  return now.getTime() < getBookingDeadline(show.showTime).getTime();
}

function bookingStatusMessage(show, now = new Date()) {
  if (!show) return 'Show not found.';
  if (show.status !== 'scheduled') return 'This show is not open for booking.';
  const showTime = new Date(show.showTime).getTime();
  if (now.getTime() >= showTime) return 'This show has already started.';
  return 'Booking closed: tickets cannot be booked within 15 minutes of the show.';
}

function calculateTotalSeats(layout) {
  const rows = Number(layout?.rows || 0);
  const seatsPerRow = Number(layout?.seatsPerRow || 0);
  const unavailable = new Set(normalizeSeatList(layout?.unavailableSeats || []));
  return Math.max(rows * seatsPerRow - unavailable.size, 0);
}

/** Build the complete, colour-ready seat map for the seat selection page. */
function buildSeatMap(show, bookedSeats = []) {
  const booked = new Set(normalizeSeatList(bookedSeats));
  const unavailable = new Set(normalizeSeatList(show.seatLayout?.unavailableSeats || []));
  const rows = [];

  for (let rowIndex = 0; rowIndex < Number(show.seatLayout.rows); rowIndex += 1) {
    const letter = rowLetter(rowIndex);
    const seats = [];
    for (let seat = 1; seat <= Number(show.seatLayout.seatsPerRow); seat += 1) {
      const seatNumber = `${letter}${seat}`;
      let status = 'available';
      if (unavailable.has(seatNumber)) status = 'unavailable';
      else if (booked.has(seatNumber)) status = 'booked';
      seats.push({ seatNumber, status });
    }
    rows.push({ row: letter, seats });
  }

  return rows;
}

module.exports = {
  BOOKING_CUTOFF_MINUTES,
  rowLetter,
  buildSeatLabels,
  normalizeSeatNumber,
  normalizeSeatList,
  isValidSeatLabel,
  getBookingDeadline,
  isBookingOpen,
  bookingStatusMessage,
  calculateTotalSeats,
  buildSeatMap
};
