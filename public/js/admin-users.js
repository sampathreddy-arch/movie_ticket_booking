/* global API, UI, Admin */
(async function () {
  'use strict';
  const currentUser = await Admin.init({
    active: 'users',
    title: 'User management',
    subtitle: 'Registered customer and administrator accounts'
  });
  if (!currentUser) return;

  const tbody = document.getElementById('usersTableBody');
  const countLabel = document.getElementById('userCount');
  const paginationTarget = document.getElementById('usersPagination');
  const searchInput = document.getElementById('userSearch');
  const roleFilter = document.getElementById('userRoleFilter');
  const modalContainer = document.getElementById('userModalContainer');

  const state = { page: 1, limit: 20, search: '', role: 'all' };
  let searchTimer = null;
  let lastFocus = null;

  function roleBadge(role) {
    const safe = role === 'admin' ? 'scheduled' : 'active';
    return `<span class="status-badge ${safe}">${UI.escape(role || 'user')}</span>`;
  }

  function renderTable(users) {
    if (!users.length) {
      tbody.innerHTML = Admin.tableEmpty(5, 'No accounts match those filters.');
      return;
    }

    tbody.innerHTML = users.map((user) => {
      const self = user._id === currentUser._id;
      return `
        <tr>
          <td>
            <div class="table-movie">
              <span class="avatar ${user.role === 'admin' ? 'avatar-admin' : ''}" aria-hidden="true">${UI.escape(UI.initials(user.name))}</span>
              <div>
                <strong>${UI.escape(user.name)}${self ? ' <span class="table-sub" style="display:inline">(you)</span>' : ''}</strong>
                <small>${UI.escape(user.email)}</small>
              </div>
            </div>
          </td>
          <td>${user.phone ? UI.escape(user.phone) : '<span class="table-sub">Not provided</span>'}</td>
          <td>${roleBadge(user.role)}</td>
          <td>${UI.dateOnly(user.createdAt)}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-secondary" type="button" data-view="${UI.escape(user._id)}">View</button>
              ${self ? '' : `<button class="btn btn-danger" type="button" data-delete="${UI.escape(user._id)}">Delete</button>`}
            </div>
          </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-view]').forEach((button) => {
      button.addEventListener('click', () => openDetails(button.dataset.view));
    });
    tbody.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', () => deleteUser(button.dataset.delete, button));
    });
  }

  function closeModal() {
    modalContainer.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus?.focus) lastFocus.focus();
  }

  function bindModal() {
    const backdrop = modalContainer.querySelector('.modal-backdrop');
    if (!backdrop) return;
    backdrop.querySelectorAll('[data-modal-close]').forEach((button) => {
      button.addEventListener('click', closeModal);
    });
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', function onEscape(event) {
      if (event.key === 'Escape') {
        document.removeEventListener('keydown', onEscape);
        closeModal();
      }
    });
  }

  async function openDetails(userId) {
    lastFocus = document.activeElement;
    modalContainer.innerHTML = `
      <div class="modal-backdrop open">
        <div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="userModalTitle">
          <div class="modal-head">
            <h2 id="userModalTitle">Account details</h2>
            <button class="modal-close" type="button" data-modal-close aria-label="Close">×</button>
          </div>
          <div class="modal-body"><div class="page-loader"><span class="spinner"></span><p>Loading profile…</p></div></div>
        </div>
      </div>`;
    document.body.style.overflow = 'hidden';
    bindModal();

    try {
      const response = await API.get(`/users/${encodeURIComponent(userId)}`);
      const user = response.user;
      const stats = response.stats || {};
      const body = modalContainer.querySelector('.modal-body');
      if (!body) return;
      body.innerHTML = `
        <div class="flex items-center gap-2 mb-2">
          <span class="avatar ${user.role === 'admin' ? 'avatar-admin' : ''}" style="width:54px;height:54px;font-size:1.05rem" aria-hidden="true">${UI.escape(UI.initials(user.name))}</span>
          <div>
            <h3 style="margin:0">${UI.escape(user.name)}</h3>
            <p class="text-muted" style="font-size:.75rem;margin:2px 0 0">${UI.escape(user.email)}</p>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Role</label><div>${roleBadge(user.role)}</div></div>
          <div class="form-group"><label>Phone</label><div>${user.phone ? UI.escape(user.phone) : '<span class="text-muted">Not provided</span>'}</div></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Registered</label><div>${UI.dateTime(user.createdAt)}</div></div>
          <div class="form-group"><label>Active bookings</label><div>${Number(stats.activeBookings) || 0}</div></div>
        </div>
        <p class="form-hint" style="margin-top:6px">Account ID: ${UI.escape(user._id)}</p>
        <div class="modal-footer" style="padding:0;border:0">
          <button class="btn btn-secondary" type="button" data-modal-close>Close</button>
        </div>`;
      body.querySelectorAll('[data-modal-close]').forEach((button) => button.addEventListener('click', closeModal));
    } catch (error) {
      const body = modalContainer.querySelector('.modal-body');
      if (body) {
        body.innerHTML = UI.emptyState({
          icon: '!',
          title: 'Could not load the profile',
          message: error.message,
          action: '<button class="btn btn-secondary" type="button" data-modal-close>Close</button>'
        });
        body.querySelectorAll('[data-modal-close]').forEach((button) => button.addEventListener('click', closeModal));
      }
      Admin.showApiError(error);
    }
  }

  async function deleteUser(userId, button) {
    const confirmed = await UI.confirmDialog({
      title: 'Delete this account?',
      message: 'The account will be removed permanently. Historical booking records are retained for reporting and the seats stay reserved. The last administrator account cannot be deleted.',
      confirmText: 'Delete account',
      danger: true
    });
    if (!confirmed) return;

    UI.setButtonLoading(button, true);
    try {
      await API.delete(`/users/${encodeURIComponent(userId)}`);
      UI.toast('Account deleted. Historical bookings were retained.', 'success');
      await loadUsers();
    } catch (error) {
      Admin.showApiError(error);
      UI.setButtonLoading(button, false);
    }
  }

  async function loadUsers() {
    try {
      const response = await API.get('/admin/users', {
        query: {
          page: state.page,
          limit: state.limit,
          search: state.search,
          role: state.role
        }
      });
      const users = response.data || [];
      const pagination = response.pagination || { page: 1, pages: 1, total: users.length, limit: state.limit };
      countLabel.textContent = `${pagination.total} account${pagination.total === 1 ? '' : 's'} found`;
      renderTable(users);
      Admin.renderPagination(paginationTarget, pagination, (page) => {
        state.page = page;
        loadUsers();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } catch (error) {
      tbody.innerHTML = Admin.tableEmpty(5, error.message);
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
      loadUsers();
    }, 320);
  });

  roleFilter.addEventListener('change', () => {
    state.role = roleFilter.value;
    state.page = 1;
    loadUsers();
  });

  document.getElementById('refreshUsersButton').addEventListener('click', () => {
    state.page = 1;
    loadUsers();
  });

  await loadUsers();
})();
