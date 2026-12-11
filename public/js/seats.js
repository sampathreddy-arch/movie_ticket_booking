/* global API, UI */
(async function () {
  'use strict';
  const user = await UI.initLayout();
  const root = document.getElementById('seatsPage');
  const showId = UI.getQuery('show');
  const DRAFT_KEY = 'cinevault_booking_draft';
  let showData = null;
  let selected = new Set();
  let bookingOpen = false;
  let latestSeats = [];
  let pollTimer = null;
  let countdownTimer = null;

  if (!showId) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '🎟️',
      title: 'No show selected',
      message: 'Choose a movie and showtime before selecting seats.',
      action: `<a class="btn btn-primary" href="${UI.pagePath('movies.html')}">Browse movies</a>`
    })}</div>`;
    return;
  }

  const money = UI.currency;
  const saveDraft = () => {
    if (!showId || !showData) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        showId,
        seats: [...selected],
        movieName: showData.show.movieName,
        savedAt: Date.now()
      }));
    } catch (_error) {
      // The page still works without draft persistence.
    }
  };

  function restoreDraft() {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft.showId !== showId || !Array.isArray(draft.seats)) return;
      const available = new Set(
        latestSeats.flatMap((row) => row.seats.filter((seat) => seat.status === 'available').map((seat) => seat.seatNumber))
      );
      selected = new Set(draft.seats.filter((seat) => available.has(seat)));
    } catch (_error) {
      selected = new Set();
    }
  }

  function seatMarkup(seat) {
    const isSelected = selected.has(seat.seatNumber);
    const status = seat.status;
    const className = isSelected ? 'selected' : status;
    const disabled = status === 'booked' || status === 'unavailable' || !bookingOpen;
    const label = isSelected
      ? `Seat ${seat.seatNumber}, selected. Press to deselect.`
      : status === 'booked'
        ? `Seat ${seat.seatNumber}, booked.`
        : status === 'unavailable'
          ? `Seat ${seat.seatNumber}, unavailable.`
          : `Seat ${seat.seatNumber}, available.`;
    return `<button class="seat ${className}" type="button" data-seat="${seat.seatNumber}" ${disabled ? 'disabled' : ''} aria-label="${label}" title="${label}"></button>`;
  }

  function renderSeatMap() {
    const aisle = Number(showData.show.seatLayout?.aisleAfter) || 0;
    document.getElementById('seatRows').innerHTML = latestSeats.map((row) => `
      <div class="seat-row" role="group" aria-label="Row ${row.row}">
        <span class="row-label">${row.row}</span>
        ${row.seats.map((seat, index) => `${seatMarkup(seat)}${aisle > 0 && index + 1 === aisle ? '<span class="seat-aisle" aria-hidden="true"></span>' : ''}`).join('')}
        <span class="row-label">${row.row}</span>
      </div>`).join('');
  }

  function selectedSeats() {
    return [...selected].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  function updateSelectionUI() {
    document.getElementById('selectedCount').textContent = selected.size;
    document.getElementById('selectedChips').innerHTML = selected.size
      ? selectedSeats().map((seat) => `<span class="seat-chip">${UI.escape(seat)}</span>`).join('')
      : '<span class="text-muted" style="font-size:.7rem">No seats selected yet</span>';
    const total = selected.size * Number(showData?.show?.ticketPrice || 0);
    document.getElementById('seatTotal').textContent = money(total);
    const proceed = document.getElementById('proceedBtn');
    if (proceed) proceed.disabled = !bookingOpen || selected.size === 0;
    saveDraft();
  }

  function countdown() {
    const label = document.getElementById('countdownLabel');
    const sub = document.getElementById('countdownSub');
    if (!label || !showData) return;
    const parts = UI.countdownParts(showData.bookingDeadline);
    if (!bookingOpen || !parts) {
      label.textContent = 'Booking closed';
      sub.textContent = 'The 15-minute booking window has ended';
      document.getElementById('countdownBox')?.classList.add('danger');
      if (bookingOpen) {
        bookingOpen = false;
        renderSeatMap();
        updateSelectionUI();
        const banner = document.getElementById('bookingClosedBanner');
        if (banner) {
          banner.classList.remove('hidden');
          banner.innerHTML = '<strong>Booking closed.</strong> Tickets cannot be booked within 15 minutes of the show.';
        }
      }
      return;
    }
    label.textContent = parts.hours > 0
      ? `${parts.hours}h ${String(parts.minutes).padStart(2, '0')}m ${String(parts.seconds).padStart(2, '0')}s`
      : `${String(parts.minutes).padStart(2, '0')}:${String(parts.seconds).padStart(2, '0')}`;
    sub.textContent = 'left to complete this booking';
  }

  async function refreshSeats({ silent = true } = {}) {
    try {
      const data = await API.get(`/shows/${encodeURIComponent(showId)}/seats`);
      latestSeats = data.seats;
      bookingOpen = Boolean(data.bookingOpen);
      showData.bookingDeadline = data.bookingDeadline;
      showData.show = { ...showData.show, ...data.show };
      const available = new Set(data.seats.flatMap((row) => row.seats.filter((seat) => seat.status === 'available').map((seat) => seat.seatNumber)));
      const lost = [...selected].filter((seat) => !available.has(seat));
      if (lost.length) {
        lost.forEach((seat) => selected.delete(seat));
        // Exactly one toast per refresh, even on a background poll, so the user
        // always knows why seats disappeared without duplicate alerts stacking.
        UI.toast(`Seat(s) ${lost.join(', ')} are no longer available.`, 'warning', 6000);
      }
      document.getElementById('availableCount').textContent = data.availableSeats;
      const banner = document.getElementById('bookingClosedBanner');
      if (banner) {
        banner.classList.toggle('hidden', bookingOpen);
        if (!bookingOpen) banner.innerHTML = `<strong>Booking closed.</strong> ${UI.escape(data.bookingMessage || 'Tickets cannot be booked within 15 minutes of the show.')}`;
      }
      renderSeatMap();
      updateSelectionUI();
      countdown();
      if (!bookingOpen) {
        clearInterval(pollTimer);
      }
    } catch (error) {
      if (!silent) UI.toast(error.message, 'error');
    }
  }

  function renderPage(data) {
    const show = data.show;
    showData = { ...data, bookingDeadline: data.bookingDeadline };
    latestSeats = data.seats;
    bookingOpen = Boolean(data.bookingOpen);

    root.innerHTML = `
      <section class="section-tight" style="padding-top:30px">
        <div class="container">
          <nav aria-label="Breadcrumb" class="text-muted" style="font-size:.72rem;margin-bottom:20px">
            <a href="${UI.pagePath('movies.html')}">Movies</a> <span aria-hidden="true">/</span>
            <a href="${UI.pagePath('movie-details.html')}?movie=${encodeURIComponent(show.movieName)}">${UI.escape(show.movieName)}</a>
            <span aria-hidden="true">/</span> <span>Select seats</span>
          </nav>
          <div class="booking-layout">
            <div class="seat-panel">
              <div class="panel-head">
                <div>
                  <h2>${UI.escape(show.movieName)}</h2>
                  <p>${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)} · ${UI.dateTime(show.showTime)}</p>
                </div>
                <span class="status-badge ${bookingOpen ? 'active' : 'cancelled'}">${bookingOpen ? 'Booking open' : 'Closed'}</span>
              </div>
              <div id="bookingClosedBanner" class="booking-closed-banner ${bookingOpen ? 'hidden' : ''}">
                <strong>Booking closed.</strong> ${UI.escape(data.bookingMessage || 'Tickets cannot be booked within 15 minutes of the show.')}
              </div>
              <div class="screen-wrap">
                <div class="screen-curve"></div>
                <span>Screen this way</span>
              </div>
              <div class="seat-map" aria-label="Interactive seat map">
                <div class="seat-rows" id="seatRows"></div>
              </div>
              <div class="legend" aria-label="Seat legend">
                <span class="legend-item"><span class="legend-seat available"></span> Available</span>
                <span class="legend-item"><span class="legend-seat selected"></span> Selected</span>
                <span class="legend-item"><span class="legend-seat booked"></span> Booked</span>
                <span class="legend-item"><span class="legend-seat unavailable"></span> Unavailable</span>
              </div>
              <p class="text-muted text-center" style="font-size:.67rem;margin:18px 0 0">Use Tab to move between seats and Enter or Space to select. Maximum 10 seats per booking.</p>
            </div>
            <aside class="booking-sidebar" aria-label="Booking summary">
              <div class="sidebar-movie">
                ${show.posterUrl ? `<img src="${UI.escape(show.posterUrl)}" alt="" data-poster>` : ''}
                <div>
                  <h3>${UI.escape(show.movieName)}</h3>
                  <p>${UI.escape(show.language)} · ${UI.duration(show.duration)}</p>
                  <p>${UI.dateTime(show.showTime)}</p>
                </div>
              </div>
              <div class="sidebar-body">
                <div class="summary-line"><span>Ticket price</span><strong>${money(show.ticketPrice)} × <span id="selectedCount">0</span></strong></div>
                <div class="summary-line"><span>Seats</span><strong><span id="availableCount">${data.availableSeats}</span> available</strong></div>
                <div class="mt-1">
                  <small class="text-muted" style="font-size:.67rem">Your selection</small>
                  <div class="seat-chips" id="selectedChips"></div>
                </div>
                <div class="summary-total"><span>Total</span><strong id="seatTotal">${money(0)}</strong></div>
                <div class="countdown-box" id="countdownBox">
                  <span aria-hidden="true">◷</span>
                  <div><strong id="countdownLabel">—</strong><small id="countdownSub">Booking closes 15 minutes before showtime</small></div>
                </div>
                <button class="btn btn-primary btn-lg btn-block mt-2" id="proceedBtn" type="button" disabled>${user ? 'Continue to summary' : 'Sign in to continue'}</button>
                <p class="form-hint text-center">Booking closes exactly 15 minutes before the show starts.</p>
              </div>
            </aside>
          </div>
        </div>
      </section>`;

    const map = document.getElementById('seatRows');
    map.addEventListener('click', (event) => {
      const button = event.target.closest('[data-seat]');
      if (!button || button.disabled || !bookingOpen) return;
      const seat = button.dataset.seat;
      if (selected.has(seat)) selected.delete(seat);
      else {
        if (selected.size >= 10) {
          UI.toast('You can select a maximum of 10 seats per booking.', 'warning');
          return;
        }
        selected.add(seat);
      }
      renderSeatMap();
      updateSelectionUI();
      document.querySelector(`[data-seat="${CSS.escape(seat)}"]`)?.focus();
    });

    document.getElementById('proceedBtn').addEventListener('click', () => {
      if (!bookingOpen) return UI.toast('Booking is closed for this show.', 'error');
      if (!selected.size) return UI.toast('Select at least one seat to continue.', 'warning');
      saveDraft();
      if (!user) {
        window.location.href = UI.loginUrl(UI.pagePath('booking-summary.html'));
        return;
      }
      window.location.href = UI.pagePath('booking-summary.html');
    });

    restoreDraft();
    renderSeatMap();
    updateSelectionUI();
    countdown();
    countdownTimer = setInterval(countdown, 1000);
    if (bookingOpen) {
      pollTimer = setInterval(() => {
        if (!document.hidden) refreshSeats();
      }, 20000);
    }
  }

  try {
    const data = await API.get(`/shows/${encodeURIComponent(showId)}/seats`);
    if (!data.show) throw new Error('Show not found.');
    renderPage(data);
  } catch (error) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '!',
      title: 'Seat map unavailable',
      message: error.message,
      action: `<a class="btn btn-secondary" href="${UI.pagePath('shows.html')}">Back to showtimes</a>`
    })}</div>`;
  }

  window.addEventListener('beforeunload', () => {
    clearInterval(pollTimer);
    clearInterval(countdownTimer);
  });
})();
