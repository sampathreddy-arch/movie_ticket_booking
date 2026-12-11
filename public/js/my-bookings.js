/* global API, UI */
(async function () {
  'use strict';
  const user = await UI.initLayout({ requireAuth: true });
  if (!user) return;

  const root = document.getElementById('bookingsPage');
  let bookings = [];
  let summary = { totalBookings: 0, activeBookings: 0, totalSpent: 0 };
  let filter = 'all';

  function render() {
    const visible = filter === 'all' ? bookings : bookings.filter((booking) => booking.bookingStatus === filter);
    const counts = {
      all: bookings.length,
      active: bookings.filter((booking) => booking.bookingStatus === 'active').length,
      cancelled: bookings.filter((booking) => booking.bookingStatus === 'cancelled').length
    };

    root.innerHTML = `
      <section class="section-tight" style="padding-top:44px">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="eyebrow">Your tickets</span>
              <h1 style="font-family:var(--font-display);font-size:clamp(2.8rem,6vw,4.8rem);font-weight:400;margin-bottom:4px">MY BOOKINGS</h1>
              <p class="text-muted">Every reservation, ticket and cancellation in one place.</p>
            </div>
            <a class="btn btn-primary" href="${UI.pagePath('movies.html')}">Book a movie</a>
          </div>

          <div class="stat-strip">
            <div class="stat-strip-card"><small>Total bookings</small><strong>${summary.totalBookings}</strong></div>
            <div class="stat-strip-card"><small>Active tickets</small><strong>${summary.activeBookings}</strong></div>
            <div class="stat-strip-card"><small>Active booking value</small><strong>${UI.currency(summary.totalSpent)}</strong></div>
          </div>

          <div class="filter-tabs" role="tablist" aria-label="Filter bookings">
            ${['all', 'active', 'cancelled'].map((key) => `
              <button class="filter-tab ${filter === key ? 'active' : ''}" type="button" role="tab" aria-selected="${filter === key}" data-filter="${key}">
                ${key === 'all' ? 'All bookings' : key === 'active' ? 'Active' : 'Cancelled'} (${counts[key]})
              </button>`).join('')}
          </div>

          <div id="bookingResults">${renderBookings(visible)}</div>
        </div>
      </section>`;

    root.querySelectorAll('[data-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        filter = button.dataset.filter;
        render();
      });
    });
    bindCancelButtons();
  }

  function renderBookings(list) {
    if (!list.length) {
      return UI.emptyState({
        icon: filter === 'cancelled' ? '↺' : '🎟️',
        title: filter === 'all' ? 'No bookings yet' : `No ${filter} bookings`,
        message: filter === 'all'
          ? 'Your seat reservations and ticket stubs will appear here after your first booking.'
          : 'Try another filter to see your other bookings.',
        action: `<a class="btn btn-primary" href="${UI.pagePath('movies.html')}">Browse movies</a>`
      });
    }

    return `<div class="booking-list">${list.map((booking) => {
      const show = booking.show;
      const poster = show?.posterUrl
        ? `<img src="${UI.escape(show.posterUrl)}" alt="" loading="lazy" data-poster>`
        : `<div style="width:90px;height:128px;border-radius:9px;background:var(--surface-3);display:grid;place-items:center;color:var(--muted-2);font-size:.7rem">No poster</div>`;
      return `
        <article class="booking-ticket">
          ${poster}
          <div>
            <div class="flex items-center gap-1 flex-wrap mb-1">
              ${UI.statusBadge(booking.bookingStatus)}
              <span class="text-muted" style="font-size:.66rem">ID · ${UI.escape(booking.bookingId)}</span>
            </div>
            <h3>${UI.escape(show?.movieName || 'Show unavailable')}</h3>
            <p>${show ? `${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}` : 'This show record has been removed.'}</p>
            <div class="booking-ticket-meta">
              <span>${show ? UI.dateTime(show.showTime) : '—'}</span>
              <span>Seats: ${booking.seats.map(UI.escape).join(', ')}</span>
              <span>Booked ${UI.dateOnly(booking.bookingDate)}</span>
            </div>
          </div>
          <div class="booking-ticket-actions">
            <span class="booking-amount">${UI.currency(booking.totalAmount)}</span>
            <a class="btn btn-secondary btn-sm" href="${UI.pagePath('ticket.html')}?booking=${encodeURIComponent(booking.bookingId)}">View ticket</a>
            ${booking.canCancel ? `<button class="btn btn-danger btn-sm" type="button" data-cancel="${UI.escape(booking.bookingId)}">Cancel booking</button>` : ''}
          </div>
        </article>`;
    }).join('')}</div>`;
  }

  function bindCancelButtons() {
    root.querySelectorAll('[data-cancel]').forEach((button) => {
      button.addEventListener('click', async () => {
        const bookingId = button.dataset.cancel;
        const confirmed = await UI.confirmDialog({
          title: 'Cancel this booking?',
          message: `Booking ${bookingId} will be cancelled and all of its seats will be released immediately. This cannot be undone.`,
          confirmText: 'Yes, cancel booking',
          danger: true
        });
        if (!confirmed) return;
        UI.setButtonLoading(button, true);
        try {
          await API.patch(`/bookings/${encodeURIComponent(bookingId)}/cancel`);
          UI.toast('Booking cancelled. Seats released back to the show.', 'success');
          await loadBookings();
        } catch (error) {
          UI.toast(error.message, 'error');
          UI.setButtonLoading(button, false);
        }
      });
    });
  }

  async function loadBookings() {
    try {
      const response = await API.get('/bookings/my');
      bookings = response.data || [];
      summary = response.summary || summary;
      render();
    } catch (error) {
      root.innerHTML = `<div class="section container">${UI.emptyState({
        icon: '!',
        title: 'Could not load bookings',
        message: error.message,
        action: '<button class="btn btn-secondary" type="button" id="retryBookings">Try again</button>'
      })}</div>`;
      document.getElementById('retryBookings')?.addEventListener('click', () => window.location.reload());
    }
  }

  await loadBookings();
})();
