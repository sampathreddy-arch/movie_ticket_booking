/* global API, UI */
(async function () {
  'use strict';
  const user = await UI.initLayout({ requireAuth: true });
  if (!user) return;

  const root = document.getElementById('confirmationPage');
  const bookingId = UI.getQuery('booking');

  if (!bookingId) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '🎟️',
      title: 'No booking ID supplied',
      message: 'Open this page from a completed booking or from My Bookings.',
      action: `<a class="btn btn-primary" href="${UI.pagePath('my-bookings.html')}">My bookings</a>`
    })}</div>`;
    return;
  }

  try {
    const response = await API.get(`/bookings/${encodeURIComponent(bookingId)}`);
    const booking = response.booking;
    const show = booking.show;

    root.innerHTML = `
      <section class="confirmation-wrap">
        <div class="container">
          <div class="success-hero">
            <div class="success-icon" aria-hidden="true">✓</div>
            <span class="eyebrow" style="justify-content:center">Payment not required · demo booking</span>
            <h1>YOU'RE ALL SET.</h1>
            <p>Your seats are reserved in MongoDB. Keep this booking ID handy — it is unique to this ticket purchase.</p>
          </div>

          <div class="confirmation-card">
            <div class="booking-ref">
              <div><small>Booking ID</small><strong>${UI.escape(booking.bookingId)}</strong></div>
              ${UI.statusBadge(booking.bookingStatus)}
            </div>
            <div class="summary-movie">
              ${show?.posterUrl ? `<img src="${UI.escape(show.posterUrl)}" alt="" data-poster>` : ''}
              <div>
                <h2>${UI.escape(show?.movieName || 'Show details unavailable')}</h2>
                <p>${show ? `${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}` : 'The show record was removed.'}</p>
                <p>${show ? `${UI.dateOnly(show.showTime)} at ${UI.timeOnly(show.showTime)}` : ''}</p>
                <div class="seat-chips">${booking.seats.map((seat) => `<span class="seat-chip static">${UI.escape(seat)}</span>`).join('')}</div>
              </div>
            </div>
            <div class="detail-row"><span>Booked for</span><strong>${UI.escape(booking.attendee?.name || user.name)} · ${UI.escape(booking.attendee?.email || user.email)}</strong></div>
            <div class="detail-row"><span>Booking date</span><strong>${UI.dateTime(booking.bookingDate)}</strong></div>
            <div class="detail-row"><span>Seats</span><strong>${booking.seats.length}</strong></div>
            <div class="detail-row"><span>Amount</span><strong>${UI.currency(booking.totalAmount)}</strong></div>
            <div class="detail-row"><span>Ticket price</span><strong>${UI.currency(booking.ticketPrice)} per seat</strong></div>
            <div class="summary-total">
              <span>Total recorded</span>
              <strong>${UI.currency(booking.totalAmount)}</strong>
            </div>
            <div class="confirmation-actions">
              <a class="btn btn-primary" href="${UI.pagePath('ticket.html')}?booking=${encodeURIComponent(booking.bookingId)}">View digital ticket</a>
              <a class="btn btn-secondary" href="${UI.pagePath('my-bookings.html')}">My bookings</a>
              <a class="btn btn-ghost" href="${UI.pagePath('movies.html')}">Book another movie</a>
            </div>
          </div>
          <p class="text-center text-muted mt-3" style="font-size:.7rem">This is a demonstration booking. No real payment, cinema reservation or ticket was purchased.</p>
        </div>
      </section>`;
  } catch (error) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '!',
      title: 'Could not load this booking',
      message: error.message,
      action: `<a class="btn btn-primary" href="${UI.pagePath('my-bookings.html')}">Go to My Bookings</a>`
    })}</div>`;
  }
})();
