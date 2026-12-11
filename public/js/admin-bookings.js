/* global API, UI, Admin */
(async function () {
  'use strict';
  const currentUser = await Admin.init({
    active: 'bookings',
    title: 'Booking management',
    subtitle: 'Every active and cancelled reservation'
  });
  if (!currentUser) return;

  const tbody = document.getElementById('bookingsTableBody');
  const countLabel = document.getElementById('bookingAdminCount');
  const paginationTarget = document.getElementById('bookingsPagination');
  const searchInput = document.getElementById('bookingAdminSearch');
  const statusFilter = document.getElementById('bookingAdminStatus');

  const state = { page: 1, limit: 20, search: '', status: 'all' };
  let searchTimer = null;

  function renderTable(bookings) {
    if (!bookings.length) {
      tbody.innerHTML = Admin.tableEmpty(7, 'No bookings match those filters.');
      return;
    }

    tbody.innerHTML = bookings.map((booking) => {
      const show = booking.show;
      const customer = booking.user;
      return `
        <tr>
          <td>
            <strong style="font-family:ui-monospace,monospace;font-size:.72rem">${UI.escape(booking.bookingId)}</strong>
            <span class="table-sub">${UI.dateTime(booking.bookingDate)}</span>
          </td>
          <td>
            ${customer
              ? `<strong>${UI.escape(customer.name)}</strong><span class="table-sub">${UI.escape(customer.email)}</span>`
              : '<span class="table-sub">Account removed</span>'}
          </td>
          <td>
            ${show
              ? `<strong>${UI.escape(show.movieName)}</strong><span class="table-sub">${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}</span><span class="table-sub">${UI.dateTime(show.showTime)}</span>`
              : '<span class="table-sub">Show removed</span>'}
          </td>
          <td>${booking.seats.map((seat) => `<span class="status-badge scheduled" style="margin:1px">${UI.escape(seat)}</span>`).join(' ')}</td>
          <td>${UI.currency(booking.totalAmount)}</td>
          <td>${UI.statusBadge(booking.bookingStatus)}</td>
          <td>
            <div class="table-actions">
              <a class="btn btn-secondary" href="${UI.pagePath('ticket.html')}?booking=${encodeURIComponent(booking.bookingId)}" target="_blank" rel="noopener">Ticket</a>
              ${booking.canCancel ? `<button class="btn btn-danger" type="button" data-cancel="${UI.escape(booking.bookingId)}">Cancel</button>` : ''}
            </div>
          </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-cancel]').forEach((button) => {
      button.addEventListener('click', () => cancelBooking(button.dataset.cancel, button));
    });
  }

  async function cancelBooking(bookingId, button) {
    const confirmed = await UI.confirmDialog({
      title: 'Cancel this booking?',
      message: `Booking ${bookingId} will be cancelled as an administrator action. Every seat in the group is released immediately and the history is retained.`,
      confirmText: 'Cancel booking',
      danger: true
    });
    if (!confirmed) return;

    UI.setButtonLoading(button, true);
    try {
      await API.patch(`/bookings/${encodeURIComponent(bookingId)}/cancel`);
      UI.toast('Booking cancelled. Seats released.', 'success');
      await loadBookings();
    } catch (error) {
      Admin.showApiError(error);
      UI.setButtonLoading(button, false);
    }
  }

  async function loadBookings() {
    try {
      const response = await API.get('/admin/bookings', {
        query: {
          page: state.page,
          limit: state.limit,
          search: state.search,
          status: state.status
        }
      });
      const bookings = response.data || [];
      const pagination = response.pagination || { page: 1, pages: 1, total: bookings.length, limit: state.limit };
      countLabel.textContent = `${pagination.total} booking${pagination.total === 1 ? '' : 's'} found`;
      renderTable(bookings);
      Admin.renderPagination(paginationTarget, pagination, (page) => {
        state.page = page;
        loadBookings();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } catch (error) {
      tbody.innerHTML = Admin.tableEmpty(7, error.message);
      countLabel.textContent = 'Unavailable';
      paginationTarget.innerHTML = '';
      Admin.showApiError(error);
    }
  }

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadBookings();
    }, 320);
  });

  statusFilter.addEventListener('change', () => {
    state.status = statusFilter.value;
    state.page = 1;
    loadBookings();
  });

  document.getElementById('refreshBookingsButton').addEventListener('click', () => {
    state.page = 1;
    loadBookings();
  });

  await loadBookings();
})();
