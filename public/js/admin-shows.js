/* global API, UI, Admin */
(async function () {
  'use strict';
  const user = await Admin.init({
    active: 'shows',
    title: 'Show management',
    subtitle: 'Schedule and configure movie shows'
  });
  if (!user) return;

  let shows = [];
  let editing = null;
  let lastFocus = null;

  const tbody = document.getElementById('showsTableBody');
  const countLabel = document.getElementById('showAdminCount');
  const search = document.getElementById('showAdminSearch');
  const statusFilter = document.getElementById('showAdminStatus');

  function toLocalInput(value) {
    const date = new Date(value);
    const pad = (number) => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function filteredShows() {
    const term = search.value.trim().toLowerCase();
    return shows.filter((show) => {
      if (statusFilter.value !== 'all' && show.status !== statusFilter.value) return false;
      if (!term) return true;
      return `${show.movieName} ${show.theatreName} ${show.screenNumber} ${show.genre} ${show.language}`.toLowerCase().includes(term);
    });
  }

  function renderTable() {
    const list = filteredShows();
    countLabel.textContent = `${list.length} of ${shows.length} shows`;
    if (!list.length) {
      tbody.innerHTML = Admin.tableEmpty(7, 'No shows match those filters. Schedule a new show to get started.');
      return;
    }
    tbody.innerHTML = list.map((show) => `
      <tr>
        <td>
          <div class="table-movie">
            ${show.posterUrl ? `<img src="${UI.escape(show.posterUrl)}" alt="" data-poster>` : '<span class="avatar">🎬</span>'}
            <div><strong>${UI.escape(show.movieName)}</strong><small>${UI.escape(show.genre)} · ${UI.escape(show.language)}</small></div>
          </div>
        </td>
        <td>${UI.escape(show.theatreName)}<span class="table-sub">${UI.escape(show.screenNumber)}</span></td>
        <td>${UI.dateTime(show.showTime)}</td>
        <td>${UI.currency(show.ticketPrice)}</td>
        <td>${show.totalSeats}<span class="table-sub">${show.seatLayout?.rows} × ${show.seatLayout?.seatsPerRow}</span></td>
        <td>${UI.statusBadge(show.status)}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-secondary" type="button" data-edit="${show._id}">Edit</button>
            <button class="btn btn-danger" type="button" data-delete="${show._id}">Delete</button>
          </div>
        </td>
      </tr>`).join('');

    tbody.querySelectorAll('[data-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const show = shows.find((item) => item._id === button.dataset.edit);
        if (show) openModal(show);
      });
    });
    tbody.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', () => deleteShow(button.dataset.delete, button));
    });
  }

  function closeModal() {
    const backdrop = document.querySelector('.modal-backdrop.admin-show-modal');
    if (backdrop) backdrop.remove();
    document.body.style.overflow = '';
    if (lastFocus?.focus) lastFocus.focus();
  }

  function openModal(show = null) {
    editing = show;
    lastFocus = document.activeElement;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(18, 30, 0, 0);
    const defaultShowTime = toLocalInput(tomorrow);
    const layout = show?.seatLayout || { rows: 8, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: [] };
    const container = document.getElementById('showModalContainer');

    container.innerHTML = `
      <div class="modal-backdrop admin-show-modal open">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="showModalTitle" style="width:min(100%,860px)">
          <div class="modal-head">
            <div><h2 id="showModalTitle">${show ? 'Edit show' : 'Schedule a new show'}</h2><p class="text-muted" style="font-size:.67rem;margin:2px 0 0">Administrator-only operation protected by JWT + role checks.</p></div>
            <button class="modal-close" type="button" data-modal-close aria-label="Close">×</button>
          </div>
          <div class="modal-body">
            <div class="form-alert" id="showFormAlert" role="alert"></div>
            <form id="showForm" novalidate>
              <div class="form-row">
                <div class="form-group">
                  <label for="showMovieName">Movie name <span class="required">*</span></label>
                  <input class="input" id="showMovieName" name="movieName" value="${UI.escape(show?.movieName || '')}" maxlength="150" required>
                  <p class="form-error" data-error-for="movieName"></p>
                </div>
                <div class="form-group">
                  <label for="showPoster">Poster URL <span class="text-muted">(optional)</span></label>
                  <input class="input" id="showPoster" name="posterUrl" value="${UI.escape(show?.posterUrl || '')}" placeholder="/images/posters/... or https://…">
                  <p class="form-error" data-error-for="posterUrl"></p>
                </div>
              </div>
              <div class="form-group">
                <label for="showDescription">Description <span class="required">*</span></label>
                <textarea class="textarea" id="showDescription" name="description" minlength="10" maxlength="3000" required>${UI.escape(show?.description || '')}</textarea>
                <p class="form-hint">10–3000 plain-text characters. HTML is stripped by the API.</p>
                <p class="form-error" data-error-for="description"></p>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="showGenre">Genre <span class="required">*</span></label>
                  <input class="input" id="showGenre" name="genre" value="${UI.escape(show?.genre || '')}" placeholder="Sci-Fi / Adventure" required>
                  <p class="form-error" data-error-for="genre"></p>
                </div>
                <div class="form-group">
                  <label for="showLanguage">Language <span class="required">*</span></label>
                  <input class="input" id="showLanguage" name="language" value="${UI.escape(show?.language || '')}" placeholder="English" required>
                  <p class="form-error" data-error-for="language"></p>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="showDuration">Duration (minutes) <span class="required">*</span></label>
                  <input class="input" id="showDuration" name="duration" type="number" min="1" max="600" value="${UI.escape(show?.duration || 120)}" required>
                  <p class="form-error" data-error-for="duration"></p>
                </div>
                <div class="form-group">
                  <label for="showPrice">Ticket price (INR) <span class="required">*</span></label>
                  <input class="input" id="showPrice" name="ticketPrice" type="number" min="1" max="100000" step="1" value="${UI.escape(show?.ticketPrice || 300)}" required>
                  <p class="form-error" data-error-for="ticketPrice"></p>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="showTheatre">Theatre <span class="required">*</span></label>
                  <input class="input" id="showTheatre" name="theatreName" value="${UI.escape(show?.theatreName || '')}" maxlength="120" required>
                  <p class="form-error" data-error-for="theatreName"></p>
                </div>
                <div class="form-group">
                  <label for="showScreen">Screen number <span class="required">*</span></label>
                  <input class="input" id="showScreen" name="screenNumber" value="${UI.escape(show?.screenNumber || '')}" placeholder="Screen 1" maxlength="20" required>
                  <p class="form-error" data-error-for="screenNumber"></p>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="showTime">Show time <span class="required">*</span></label>
                  <input class="input" id="showTime" name="showTime" type="datetime-local" value="${show ? toLocalInput(show.showTime) : defaultShowTime}" required>
                  <p class="form-error" data-error-for="showTime"></p>
                </div>
                <div class="form-group">
                  <label for="showStatus">Status</label>
                  <select class="select" id="showStatus" name="status">
                    ${['scheduled', 'cancelled', 'completed'].map((status) => `<option value="${status}" ${show?.status === status ? 'selected' : ''}>${status}</option>`).join('')}
                  </select>
                  <p class="form-error" data-error-for="status"></p>
                </div>
              </div>

              <div style="padding:16px;border:1px solid var(--border);border-radius:10px;background:rgba(255,255,255,.015);margin-bottom:18px">
                <h3 style="font-size:.82rem;margin-bottom:4px">Seat layout</h3>
                <p class="form-hint" style="margin-top:0">Rows use letters (A–Z). Seat numbers run left to right. Unavailable seats are grey in the public seat map.</p>
                <div class="form-row">
                  <div class="form-group">
                    <label for="layoutRows">Rows <span class="required">*</span></label>
                    <input class="input" id="layoutRows" name="rows" type="number" min="1" max="26" value="${UI.escape(layout.rows)}" required>
                    <p class="form-error" data-error-for="rows"></p>
                  </div>
                  <div class="form-group">
                    <label for="layoutSeatsPerRow">Seats per row <span class="required">*</span></label>
                    <input class="input" id="layoutSeatsPerRow" name="seatsPerRow" type="number" min="1" max="30" value="${UI.escape(layout.seatsPerRow)}" required>
                    <p class="form-error" data-error-for="seatsPerRow"></p>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label for="layoutAisle">Aisle after seat #</label>
                    <input class="input" id="layoutAisle" name="aisleAfter" type="number" min="0" max="30" value="${UI.escape(layout.aisleAfter || 0)}">
                  </div>
                  <div class="form-group">
                    <label for="layoutUnavailable">Unavailable seats</label>
                    <input class="input" id="layoutUnavailable" name="unavailableSeats" value="${UI.escape((layout.unavailableSeats || []).join(', '))}" placeholder="A1, H12">
                  </div>
                </div>
                <p class="form-hint" id="seatCapacityPreview"></p>
              </div>

              <div class="modal-footer" style="padding:0;border:0">
                <button class="btn btn-secondary" type="button" data-modal-close>Cancel</button>
                <button class="btn btn-primary" id="saveShowButton" type="submit">${show ? 'Save changes' : 'Schedule show'}</button>
              </div>
            </form>
          </div>
        </div>
      </div>`;

    document.body.style.overflow = 'hidden';
    const backdrop = container.querySelector('.modal-backdrop');
    backdrop.querySelectorAll('[data-modal-close]').forEach((button) => button.addEventListener('click', closeModal));
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', function onEscape(event) {
      if (event.key === 'Escape') {
        document.removeEventListener('keydown', onEscape);
        closeModal();
      }
    });
    updateCapacityPreview();
    ['layoutRows', 'layoutSeatsPerRow', 'layoutUnavailable'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateCapacityPreview);
    });
    document.getElementById('showForm').addEventListener('submit', saveShow);
    setTimeout(() => document.getElementById('showMovieName').focus(), 30);
  }

  function parseUnavailable() {
    return [...new Set(document.getElementById('layoutUnavailable').value
      .toUpperCase()
      .split(/[\s,]+/)
      .map((seat) => seat.trim())
      .filter(Boolean))];
  }

  function updateCapacityPreview() {
    const rows = Number(document.getElementById('layoutRows')?.value) || 0;
    const seats = Number(document.getElementById('layoutSeatsPerRow')?.value) || 0;
    const unavailable = parseUnavailable();
    const total = Math.max(rows * seats - unavailable.length, 0);
    const target = document.getElementById('seatCapacityPreview');
    if (target) target.textContent = `${rows * seats} physical seats − ${unavailable.length} unavailable = ${total} bookable seats.`;
  }

  async function saveShow(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const alert = document.getElementById('showFormAlert');
    const button = document.getElementById('saveShowButton');
    UI.clearFieldErrors(form);
    UI.hideFormAlert(alert);

    const showTimeValue = form.showTime.value;
    const showTime = showTimeValue ? new Date(showTimeValue) : null;
    if (!showTime || Number.isNaN(showTime.getTime()) || showTime.getTime() <= Date.now()) {
      return UI.showFieldErrors(form, [{ field: 'showTime', message: 'Choose a future show time.' }]);
    }

    const payload = {
      movieName: form.movieName.value.trim(),
      description: form.description.value.trim(),
      posterUrl: form.posterUrl.value.trim(),
      genre: form.genre.value.trim(),
      language: form.language.value.trim(),
      duration: Number(form.duration.value),
      theatreName: form.theatreName.value.trim(),
      screenNumber: form.screenNumber.value.trim(),
      showTime: showTime.toISOString(),
      ticketPrice: Number(form.ticketPrice.value),
      seatLayout: {
        rows: Number(form.rows.value),
        seatsPerRow: Number(form.seatsPerRow.value),
        aisleAfter: Number(form.aisleAfter.value),
        unavailableSeats: parseUnavailable()
      }
    };
    if (editing) {
      payload.status = form.status.value;
      // The datetime-local control only has minute precision. If the admin did
      // not actually change the time, omit it so a show with active bookings is
      // not rejected with a false "time changed" conflict.
      if (showTimeValue === toLocalInput(editing.showTime)) delete payload.showTime;
    }

    UI.setButtonLoading(button, true);
    try {
      if (editing) {
        await API.put(`/shows/${editing._id}`, payload);
        UI.toast('Show updated successfully.', 'success');
      } else {
        await API.post('/shows', payload);
        UI.toast('Show scheduled successfully.', 'success');
      }
      closeModal();
      await loadShows();
    } catch (error) {
      UI.showFormAlert(alert, error.message);
      if (Array.isArray(error.details)) {
        // The API reports nested layout fields as seatLayout.rows and
        // seatLayout.seatsPerRow, while the inputs are named rows/seatsPerRow.
        // Map the names so the correct controls are marked invalid and focused.
        const aliases = {
          'seatLayout.rows': 'rows',
          'seatLayout.seatsPerRow': 'seatsPerRow',
          'seatLayout.aisleAfter': 'aisleAfter',
          'seatLayout.unavailableSeats': 'unavailableSeats'
        };
        UI.showFieldErrors(form, error.details.map((detail) => ({
          ...detail,
          field: aliases[detail.field] || detail.field
        })));
      }
      Admin.showApiError(error);
      UI.setButtonLoading(button, false);
    }
  }

  async function deleteShow(id, button) {
    const show = shows.find((item) => item._id === id);
    const confirmed = await UI.confirmDialog({
      title: 'Delete this show?',
      message: `"${show?.movieName || 'This show'}" will be permanently removed. Shows with active bookings cannot be deleted.`,
      confirmText: 'Delete show',
      danger: true
    });
    if (!confirmed) return;
    UI.setButtonLoading(button, true);
    try {
      await API.delete(`/shows/${id}`);
      UI.toast('Show deleted.', 'success');
      await loadShows();
    } catch (error) {
      Admin.showApiError(error);
      UI.setButtonLoading(button, false);
    }
  }

  async function loadShows() {
    try {
      const response = await API.get('/shows', { query: { includePast: 'true', limit: 100 } });
      shows = (response.data || []).sort((a, b) => new Date(b.showTime) - new Date(a.showTime));
      renderTable();
    } catch (error) {
      tbody.innerHTML = Admin.tableEmpty(7, error.message);
      Admin.showApiError(error);
    }
  }

  document.getElementById('addShowButton').addEventListener('click', () => openModal());
  search.addEventListener('input', renderTable);
  statusFilter.addEventListener('change', renderTable);

  await loadShows();
  if (UI.getQuery('new') === '1') openModal();
})();
