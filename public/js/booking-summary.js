/* global API, UI */
(async function () {
  'use strict';
  const user = await UI.initLayout({ requireAuth: true });
  if (!user) return;

  const root = document.getElementById('summaryPage');
  const DRAFT_KEY = 'cinevault_booking_draft';
  let draft = null;
  let showData = null;
  let seats = [];
  let bookingOpen = false;
  let countdownTimer = null;

  try {
    draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
  } catch (_error) {
    draft = null;
  }

  if (!draft || !draft.showId || !Array.isArray(draft.seats) || !draft.seats.length) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '🎟️',
      title: 'No seats selected',
      message: 'Your seat selection has expired or was not started. Pick a show and choose your seats first.',
      action: `<a class="btn btn-primary" href="${UI.pagePath('movies.html')}">Browse movies</a>`
    })}</div>`;
    return;
  }

  function removeUnavailableSeats() {
    const available = new Set(
      seats.flatMap((row) => row.seats.filter((seat) => seat.status === 'available').map((seat) => seat.seatNumber))
    );
    const lost = draft.seats.filter((seat) => !available.has(seat));
    if (lost.length) {
      draft.seats = draft.seats.filter((seat) => available.has(seat));
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      UI.toast(`Seat(s) ${lost.join(', ')} are no longer available and were removed.`, 'warning', 6500);
    }
    return lost;
  }

  function updateCountdown() {
    const label = document.getElementById('summaryCountdown');
    if (!label || !showData) return;
    const parts = UI.countdownParts(showData.bookingDeadline);
    if (!bookingOpen || !parts) {
      label.textContent = 'Booking closed';
      const button = document.getElementById('confirmBooking');
      if (button) button.disabled = true;
      return;
    }
    label.textContent = parts.hours > 0
      ? `${parts.hours}h ${String(parts.minutes).padStart(2, '0')}m`
      : `${String(parts.minutes).padStart(2, '0')}:${String(parts.seconds).padStart(2, '0')}`;
  }

  function render() {
    const show = showData.show;
    const total = Number(show.ticketPrice) * draft.seats.length;

    root.innerHTML = `
      <section class="section-tight" style="padding-top:34px">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="eyebrow">Checkout · demo</span>
              <h1 style="font-family:var(--font-display);font-size:clamp(2.8rem,6vw,4.8rem);font-weight:400;margin-bottom:4px">BOOKING SUMMARY</h1>
              <p class="text-muted">Review your seats and confirm. No payment gateway is involved in this academic demo.</p>
            </div>
            <a class="btn btn-secondary" href="${UI.pagePath('seats.html')}?show=${encodeURIComponent(draft.showId)}">← Change seats</a>
          </div>

          <div class="checkout-grid">
            <div class="summary-card">
              <div class="summary-movie">
                ${show.posterUrl ? `<img src="${UI.escape(show.posterUrl)}" alt="" data-poster>` : ''}
                <div>
                  <span class="status-badge scheduled">${bookingOpen ? 'Booking open' : 'Booking closed'}</span>
                  <h2>${UI.escape(show.movieName)}</h2>
                  <p>${UI.escape(show.genre)} · ${UI.escape(show.language)} · ${UI.duration(show.duration)}</p>
                  <p>${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}</p>
                </div>
              </div>

              <div class="summary-section">
                <h3>Show details</h3>
                <div class="detail-row"><span>Date</span><strong>${UI.dateOnly(show.showTime)}</strong></div>
                <div class="detail-row"><span>Showtime</span><strong>${UI.timeOnly(show.showTime)}</strong></div>
                <div class="detail-row"><span>Booking closes</span><strong>${UI.dateTime(showData.bookingDeadline)}</strong></div>
              </div>

              <div class="summary-section">
                <h3>Your seats (${draft.seats.length})</h3>
                <div class="seat-chips">${draft.seats.map((seat) => `<span class="seat-chip static">${UI.escape(seat)}</span>`).join('')}</div>
                <p class="form-hint">Seats are reserved only after you press Confirm booking.</p>
              </div>

              <div class="summary-section">
                <h3>Price breakdown</h3>
                <div class="detail-row"><span>Ticket price × ${draft.seats.length}</span><strong>${UI.currency(show.ticketPrice)} × ${draft.seats.length}</strong></div>
                <div class="detail-row"><span>Convenience fee</span><strong>₹0 (demo)</strong></div>
                <div class="detail-row" style="padding-top:12px;border-top:1px solid var(--border);margin-top:6px"><span>Total amount</span><strong style="font-size:1.1rem">${UI.currency(total)}</strong></div>
              </div>
            </div>

            <aside class="checkout-aside" aria-label="Confirm booking">
              <h3>Ready for the big screen?</h3>
              <p class="text-muted" style="font-size:.78rem">A single booking ID will group these seats. If another user books one of them first, the entire transaction is rolled back safely.</p>
              <div class="summary-line"><span>Signed in as</span><strong>${UI.escape(user.name)}</strong></div>
              <div class="summary-line"><span>Seats</span><strong>${draft.seats.length}</strong></div>
              <div class="summary-total"><span>Total</span><strong>${UI.currency(total)}</strong></div>
              <div class="countdown-box"><span aria-hidden="true">◷</span><div><strong id="summaryCountdown">—</strong><small>until booking closes</small></div></div>
              <label class="checkbox mt-2"><input type="checkbox" id="demoAcknowledge" checked> I understand this is a demo confirmation and no real payment is processed.</label>
              <div class="demo-note"><span aria-hidden="true">ℹ</span><span>Booking amount is recorded in MongoDB for project statistics. No card details are requested.</span></div>
              <button class="btn btn-primary btn-lg btn-block" id="confirmBooking" type="button" ${!bookingOpen ? 'disabled' : ''}>Confirm booking · ${UI.currency(total)}</button>
              <p class="form-hint text-center">By confirming you accept the demo booking terms.</p>
            </aside>
          </div>
        </div>
      </section>`;

    updateCountdown();
    document.getElementById('confirmBooking').addEventListener('click', confirmBooking);
  }

  async function confirmBooking() {
    const button = document.getElementById('confirmBooking');
    if (!bookingOpen) return UI.toast('Booking is closed for this show.', 'error');
    if (!document.getElementById('demoAcknowledge').checked) {
      return UI.toast('Please acknowledge the demo booking notice.', 'warning');
    }

    UI.setButtonLoading(button, true);
    try {
      const response = await API.post('/bookings', {
        showId: draft.showId,
        seatNumbers: draft.seats
      });
      sessionStorage.removeItem(DRAFT_KEY);
      window.location.href = `${UI.pagePath('booking-confirmation.html')}?booking=${encodeURIComponent(response.booking.bookingId)}`;
    } catch (error) {
      UI.toast(error.message, 'error', 6500);
      if (Array.isArray(error.details)) {
        error.details.forEach((detail) => UI.toast(detail.message, 'error', 6500));
      }
      await refreshAvailability();
      UI.setButtonLoading(button, false);
    }
  }

  async function refreshAvailability() {
    try {
      const latest = await API.get(`/shows/${encodeURIComponent(draft.showId)}/seats`);
      seats = latest.seats;
      showData = { ...latest, bookingDeadline: latest.bookingDeadline };
      bookingOpen = Boolean(latest.bookingOpen) && draft.seats.length > 0;
      const lost = removeUnavailableSeats();
      if (lost.length && draft.seats.length === 0) {
        root.innerHTML = `<div class="section container">${UI.emptyState({
          icon: '😕',
          title: 'Those seats were just taken',
          message: 'All selected seats have now been booked. Please choose different seats.',
          action: `<a class="btn btn-primary" href="${UI.pagePath('seats.html')}?show=${encodeURIComponent(draft.showId)}">Choose seats again</a>`
        })}</div>`;
        return;
      }
      render();
    } catch (error) {
      UI.toast(`Could not refresh seats: ${error.message}`, 'error');
    }
  }

  try {
    const data = await API.get(`/shows/${encodeURIComponent(draft.showId)}/seats`);
    seats = data.seats;
    showData = { ...data, bookingDeadline: data.bookingDeadline };
    bookingOpen = Boolean(data.bookingOpen);
    removeUnavailableSeats();
    if (!draft.seats.length) {
      root.innerHTML = `<div class="section container">${UI.emptyState({
        icon: '😕',
        title: 'Those seats were just taken',
        message: 'All selected seats are no longer available. Please choose different seats.',
        action: `<a class="btn btn-primary" href="${UI.pagePath('seats.html')}?show=${encodeURIComponent(draft.showId)}">Choose seats again</a>`
      })}</div>`;
      return;
    }
    render();
    countdownTimer = setInterval(updateCountdown, 1000);
  } catch (error) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '!',
      title: 'Summary unavailable',
      message: error.message,
      action: `<a class="btn btn-secondary" href="${UI.pagePath('shows.html')}">Back to showtimes</a>`
    })}</div>`;
  }

  window.addEventListener('beforeunload', () => clearInterval(countdownTimer));
})();
