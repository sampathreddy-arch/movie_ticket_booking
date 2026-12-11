/* global API, UI */
(function () {
  'use strict';

  const icons = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    shows: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 2.7-5 6-5s6 2 6 5M16 5a3 3 0 010 6M17 15c2.4.5 4 2.2 4 5"/></svg>',
    bookings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v3a2 2 0 100 4v3a2 2 0 01-2 2H6a2 2 0 01-2-2v-3a2 2 0 100-4V7z"/><path d="M13 5v14" stroke-dasharray="2 3"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.6 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.6-3.8-9S9.5 5.5 12 3z"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 4H5a2 2 0 00-2 2v12a2 2 0 002 2h5M14 8l4 4-4 4M18 12H9"/></svg>'
  };

  const nav = [
    { key: 'dashboard', label: 'Dashboard', href: 'admin-dashboard.html', icon: icons.dashboard },
    { key: 'shows', label: 'Show management', href: 'admin-shows.html', icon: icons.shows },
    { key: 'users', label: 'Users', href: 'admin-users.html', icon: icons.users },
    { key: 'bookings', label: 'Bookings', href: 'admin-bookings.html', icon: icons.bookings }
  ];

  async function init({ active = 'dashboard', title = 'Dashboard', subtitle = '' } = {}) {
    let user = null;
    try {
      user = await API.me();
    } catch (_error) {
      user = null;
    }

    if (!user) {
      UI.setFlash('Administrator sign-in is required.', 'info');
      window.location.replace(UI.loginUrl());
      return null;
    }
    if (user.role !== 'admin') {
      UI.setFlash('Administrator access is required for that page.', 'error');
      window.location.replace(UI.pagePath('index.html'));
      return null;
    }

    UI.state.user = user;
    const sidebar = document.getElementById('admin-sidebar');
    const topbar = document.getElementById('admin-topbar');
    if (!sidebar || !topbar) return user;

    sidebar.innerHTML = `
      <a class="admin-brand" href="admin-dashboard.html">
        <span class="brand-mark">C</span>
        <span>
          <span class="brand-name">CINE<span>VAULT</span></span>
          <small>Admin console</small>
        </span>
      </a>
      <nav class="admin-nav" aria-label="Admin navigation">
        <span class="admin-nav-label">Operations</span>
        ${nav.map((item) => `
          <a href="${item.href}" class="${active === item.key ? 'active' : ''}" ${active === item.key ? 'aria-current="page"' : ''}>
            ${item.icon}<span>${item.label}</span>
          </a>`).join('')}
      </nav>
      <div class="admin-sidebar-footer">
        <a class="admin-nav" href="${UI.pagePath('index.html')}" style="display:block">
          <span class="quick-action" style="margin-bottom:10px">${icons.site}<span>View website</span><span>↗</span></span>
        </a>
        <div class="admin-user">
          <span class="avatar avatar-admin">${UI.escape(UI.initials(user.name))}</span>
          <div>
            <strong>${UI.escape(user.name)}</strong>
            <small>${UI.escape(user.email)}</small>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" type="button" data-admin-logout>${icons.logout} Sign out</button>
      </div>`;

    topbar.innerHTML = `
      <div class="admin-topbar-left">
        <button class="btn btn-secondary btn-icon admin-sidebar-toggle" type="button" aria-label="Open admin menu" data-admin-menu>☰</button>
        <div>
          <h1>${UI.escape(title)}</h1>
          <p>${UI.escape(subtitle || `Signed in as ${user.name}`)}</p>
        </div>
      </div>
      <div class="flex items-center gap-1">
        <span class="status-badge active">Live database</span>
        <a class="btn btn-secondary btn-sm" href="${UI.pagePath('index.html')}">View site</a>
      </div>`;

    const scrim = document.createElement('div');
    scrim.className = 'admin-scrim';
    document.body.appendChild(scrim);

    const closeMenu = () => {
      sidebar.classList.remove('open');
      scrim.classList.remove('open');
    };
    document.querySelector('[data-admin-menu]')?.addEventListener('click', () => {
      sidebar.classList.add('open');
      scrim.classList.add('open');
    });
    scrim.addEventListener('click', closeMenu);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenu();
    });

    document.querySelector('[data-admin-logout]')?.addEventListener('click', async (event) => {
      UI.setButtonLoading(event.currentTarget, true);
      try {
        await API.post('/auth/logout');
        window.location.href = UI.pagePath('index.html');
      } catch (error) {
        UI.toast(error.message, 'error');
        UI.setButtonLoading(event.currentTarget, false);
      }
    });

    UI.consumeFlash();
    return user;
  }

  function requireAdmin(handler) {
    return async (options) => {
      const user = await init(options);
      if (!user) return;
      await handler(user);
    };
  }

  function tableEmpty(colspan, message = 'No records found.') {
    return `<tr><td colspan="${colspan}" style="padding:38px;text-align:center;color:var(--muted)">${UI.escape(message)}</td></tr>`;
  }

  function renderPagination(container, pagination, onChange) {
    if (!container) return;
    const { page = 1, pages = 1, total = 0, limit = 20 } = pagination;
    container.innerHTML = `
      <span>Showing ${total === 0 ? 0 : (page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total}</span>
      <div class="pagination-actions">
        <button class="btn btn-secondary" type="button" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Previous</button>
        <button class="btn btn-secondary" type="button" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next</button>
      </div>`;
    container.querySelectorAll('[data-page]').forEach((button) => {
      button.addEventListener('click', () => onChange(Number(button.dataset.page)));
    });
  }

  function showApiError(error) {
    UI.toast(error.message || 'Something went wrong.', 'error');
    if (Array.isArray(error.details) && error.details.length) {
      UI.toast(error.details.map((item) => item.message).join(' '), 'error', 6500);
    }
  }

  window.Admin = { init, requireAdmin, tableEmpty, renderPagination, showApiError, icons };
})();
