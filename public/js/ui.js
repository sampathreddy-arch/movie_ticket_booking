/* global API, ApiRequestError */
(function () {
  'use strict';

  const state = { user: null, headerBound: false };

  const escape = (value = '') =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');

  const isHome = () => {
    const path = window.location.pathname.replace(/\\/g, '/');
    return path === '/' || (path.endsWith('/index.html') && !path.includes('/pages/'));
  };

  // The home page lives at the site root (public/index.html is served at "/"),
  // while every other page lives under /pages. Returning "/" for the home page
  // avoids linking to the non-existent /pages/index.html from inner pages.
  const pagePath = (file) => {
    if (file === 'index.html' || file === '/index.html') return '/';
    return isHome() ? `/pages/${file}` : file;
  };
  const homePath = () => '/';

  const currency = (value) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(Number(value) || 0);

  const dateTime = (value, options = {}) => {
    if (!value) return '—';
    return new Date(value).toLocaleString('en-IN', {
      weekday: options.weekday || 'short',
      day: '2-digit',
      month: 'short',
      year: options.year || undefined,
      hour: '2-digit',
      minute: '2-digit',
      ...options
    });
  };

  const dateOnly = (value) => {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const timeOnly = (value) => {
    if (!value) return '—';
    return new Date(value).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const duration = (minutes) => {
    const value = Number(minutes) || 0;
    const hours = Math.floor(value / 60);
    const mins = value % 60;
    return `${hours}h${mins ? ` ${mins}m` : ''}`;
  };

  const initials = (name = '') =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'CV';

  const relativeTime = (value) => {
    const diff = Date.now() - new Date(value).getTime();
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;
    return dateOnly(value);
  };

  const getQuery = (key, fallback = '') => new URLSearchParams(window.location.search).get(key) || fallback;

  const safeNext = (value, fallback) => {
    if (!value) return fallback;
    try {
      // Resolve both absolute paths ("/pages/x.html") and page-relative links
      // ("booking-summary.html") and reject any cross-origin destination.
      const url = new URL(value, window.location.href);
      if (url.origin !== window.location.origin) return fallback;
      return `${url.pathname}${url.search}${url.hash}`;
    } catch (_error) {
      return fallback;
    }
  };

  const loginUrl = (next = window.location.pathname + window.location.search) =>
    pagePath(`login.html?next=${encodeURIComponent(safeNext(next, '/'))}`);

  function setFlash(message, type = 'info') {
    try {
      sessionStorage.setItem('cinevault_flash', JSON.stringify({ message, type }));
    } catch (_error) {
      // Session state is optional.
    }
  }

  function consumeFlash() {
    try {
      const raw = sessionStorage.getItem('cinevault_flash');
      if (!raw) return;
      sessionStorage.removeItem('cinevault_flash');
      const flash = JSON.parse(raw);
      if (flash?.message) toast(flash.message, flash.type);
    } catch (_error) {
      // Ignore malformed UI state.
    }
  }

  function toast(message, type = 'info', timeout = 4500) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      container.setAttribute('role', 'status');
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const icons = { success: '✓', error: '!', warning: '!', info: 'i' };
    const item = document.createElement('div');
    item.className = `toast ${type}`;
    item.innerHTML = `<span class="toast-icon" aria-hidden="true">${icons[type] || 'i'}</span><p></p>`;
    item.querySelector('p').textContent = message;
    container.appendChild(item);

    const remove = () => {
      item.classList.add('removing');
      setTimeout(() => item.remove(), 220);
    };
    item.addEventListener('click', remove);
    setTimeout(remove, timeout);
  }

  function confirmDialog({
    title = 'Please confirm',
    message = 'Are you sure?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    danger = false
  } = {}) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop open';
      backdrop.innerHTML = `
        <div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
          <div class="modal-head">
            <h2 id="confirmTitle">${escape(title)}</h2>
            <button class="modal-close" type="button" data-confirm-cancel aria-label="Close dialog">×</button>
          </div>
          <div class="modal-body"><p class="dialog-message">${escape(message)}</p></div>
          <div class="modal-footer">
            <button class="btn btn-secondary" type="button" data-confirm-cancel>${escape(cancelText)}</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm-ok>${escape(confirmText)}</button>
          </div>
        </div>`;
      document.body.appendChild(backdrop);
      const previousFocus = document.activeElement;
      const ok = backdrop.querySelector('[data-confirm-ok]');
      setTimeout(() => ok.focus(), 30);

      const close = (result) => {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
        if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
        resolve(result);
      };
      const onKey = (event) => {
        if (event.key === 'Escape') close(false);
      };
      document.addEventListener('keydown', onKey);
      backdrop.querySelectorAll('[data-confirm-cancel]').forEach((button) => {
        button.addEventListener('click', () => close(false));
      });
      ok.addEventListener('click', () => close(true));
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) close(false);
      });
    });
  }

  function initialsHtml(user, admin = false) {
    return `<span class="avatar ${admin ? 'avatar-admin' : ''}" aria-hidden="true">${escape(initials(user?.name))}</span>`;
  }

  function renderHeader(user, active = '') {
    const target = document.getElementById('site-header');
    if (!target) return;

    const navItem = (key, label, href) =>
      `<a class="nav-link ${active === key ? 'active' : ''}" href="${href}" ${active === key ? 'aria-current="page"' : ''}>${label}</a>`;

    const mobileAuth = user
      ? ''
      : `<div class="mobile-nav-auth">
           <a class="btn btn-secondary btn-sm" href="${pagePath('login.html')}">Sign in</a>
           <a class="btn btn-primary btn-sm" href="${pagePath('register.html')}">Sign up</a>
         </div>`;

    const actions = user
      ? `<div class="user-menu">
           <button class="user-menu-toggle" type="button" aria-haspopup="true" aria-expanded="false">
             ${initialsHtml(user, user.role === 'admin')}
             <span>${escape(user.name.split(' ')[0])}</span>
             <span aria-hidden="true">⌄</span>
           </button>
           <div class="user-dropdown" role="menu">
             <div class="dropdown-head">
               <strong>${escape(user.name)}</strong>
               <small>${escape(user.email)}</small>
             </div>
             <a class="dropdown-link" role="menuitem" href="${pagePath('profile.html')}">My profile</a>
             <a class="dropdown-link" role="menuitem" href="${pagePath('my-bookings.html')}">My bookings</a>
             ${user.role === 'admin' ? `<a class="dropdown-link" role="menuitem" href="${pagePath('admin-dashboard.html')}">Admin dashboard</a>` : ''}
             <div class="dropdown-action">
               <button class="btn btn-secondary btn-sm btn-block" type="button" role="menuitem" data-action="logout">Sign out</button>
             </div>
           </div>
         </div>`
      : `<a class="btn btn-ghost btn-sm" href="${pagePath('login.html')}">Sign in</a>
         <a class="btn btn-primary btn-sm" href="${pagePath('register.html')}">Sign up</a>`;

    target.innerHTML = `
      <header class="site-header" id="siteHeader">
        <div class="container nav-wrap">
          <a class="brand" href="${homePath()}" aria-label="CineVault home">
            <svg width="34" height="32" viewBox="0 0 34 32" aria-hidden="true"><path fill="#fa3047" d="M1 5Q1 2 4 2H30Q33 2 33 5V12A4 4 0 0 0 33 20V27Q33 30 30 30H4Q1 30 1 27V20A4 4 0 0 0 1 12Z"/><path d="M13 9L24 16 13 23Z" fill="white"/></svg>
            <span class="brand-name">CINE<span>VAULT</span></span>
          </a>
          <nav class="nav-links" id="primaryNav" aria-label="Primary navigation">
            ${navItem('home', 'Home', homePath())}
            ${navItem('movies', 'Movies', pagePath('movies.html'))}
            ${navItem('shows', 'Showtimes', pagePath('shows.html'))}
            ${navItem('bookings', 'My Bookings', pagePath('my-bookings.html'))}
            ${navItem('about', 'About', pagePath('about.html'))}
            ${user?.role === 'admin' ? navItem('admin', 'Admin', pagePath('admin-dashboard.html')) : ''}
            ${mobileAuth}
          </nav>
          <div class="nav-actions">
            ${actions}
            <button class="mobile-toggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="primaryNav">☰</button>
          </div>
        </div>
      </header>`;

    bindHeader();
  }

  function bindHeader() {
    if (state.headerBound) return;
    state.headerBound = true;

    document.addEventListener('click', async (event) => {
      const toggle = event.target.closest('.mobile-toggle');
      if (toggle) {
        const header = document.getElementById('siteHeader');
        const open = !header.classList.contains('nav-open');
        header.classList.toggle('nav-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      }

      const userToggle = event.target.closest('.user-menu-toggle');
      if (userToggle) {
        const menu = userToggle.closest('.user-menu');
        const open = !menu.classList.contains('open');
        document.querySelectorAll('.user-menu.open').forEach((item) => item.classList.remove('open'));
        menu.classList.toggle('open', open);
        userToggle.setAttribute('aria-expanded', String(open));
      } else if (!event.target.closest('.user-dropdown')) {
        document.querySelectorAll('.user-menu.open').forEach((item) => item.classList.remove('open'));
      }

      const logout = event.target.closest('[data-action="logout"]');
      if (logout) {
        logout.disabled = true;
        try {
          await API.post('/auth/logout');
          state.user = null;
          window.location.href = homePath();
        } catch (error) {
          toast(error.message, 'error');
          logout.disabled = false;
        }
      }
    });

    window.addEventListener('scroll', () => {
      document.getElementById('siteHeader')?.classList.toggle('scrolled', window.scrollY > 8);
    }, { passive: true });
  }

  function renderFooter() {
    const target = document.getElementById('site-footer');
    if (!target) return;
    target.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-main">
            <div class="footer-brand">
              <a class="brand" href="${homePath()}">
                <svg width="34" height="32" viewBox="0 0 34 32" aria-hidden="true"><path fill="#fa3047" d="M1 5Q1 2 4 2H30Q33 2 33 5V12A4 4 0 0 0 33 20V27Q33 30 30 30H4Q1 30 1 27V20A4 4 0 0 0 1 12Z"/><path d="M13 9L24 16 13 23Z" fill="white"/></svg>
                <span class="brand-name">CINE<span>VAULT</span></span>
              </a>
              <p>A full-stack cinema booking experience built for LG1 Brief 50. Real shows, real seats and atomic reservations backed by MongoDB.</p>
            </div>
            <div class="footer-col">
              <h4>Explore</h4>
              <a href="${pagePath('movies.html')}">Now showing</a>
              <a href="${pagePath('shows.html')}">Showtimes</a>
              <a href="${pagePath('my-bookings.html')}">My bookings</a>
            </div>
            <div class="footer-col">
              <h4>Account</h4>
              <a href="${pagePath('login.html')}">Sign in</a>
              <a href="${pagePath('register.html')}">Create account</a>
              <a href="${pagePath('profile.html')}">Profile</a>
            </div>
            <div class="footer-col">
              <h4>Project</h4>
              <a href="${pagePath('about.html')}">Team &amp; roles</a>
              <a href="/api/health">API health</a>
              <span>Academic project · LG1</span>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© ${new Date().getFullYear()} CineVault · Movie Ticket Booking System</span>
            <span class="footer-badge"><span aria-hidden="true">●</span> Demo booking · no real payments</span>
          </div>
        </div>
      </footer>`;
  }

  async function initLayout({ requireAuth = false, requireAdmin = false } = {}) {
    const active = document.body.dataset.nav || '';
    let user = null;
    try {
      user = await API.me();
    } catch (error) {
      user = null;
      if (error.status !== 401) toast('Could not verify your session. Some features may be unavailable.', 'warning');
    }
    state.user = user;

    if (requireAdmin && (!user || user.role !== 'admin')) {
      if (!user) {
        window.location.replace(loginUrl());
      } else {
        setFlash('Administrator access is required for that page.', 'error');
        window.location.replace(pagePath('index.html'));
      }
      return null;
    }

    if (requireAuth && !user) {
      setFlash('Please sign in to continue.', 'info');
      window.location.replace(loginUrl());
      return null;
    }

    renderHeader(user, active);
    renderFooter();
    consumeFlash();
    if (!user) document.getElementById('siteHeader')?.classList.add('guest');
    return user;
  }

  function setButtonLoading(button, loading) {
    if (!button) return;
    button.classList.toggle('loading', loading);
    button.disabled = loading;
  }

  function showFormAlert(element, message, type = 'error') {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('success', type === 'success');
    element.classList.add('visible');
  }

  function hideFormAlert(element) {
    if (!element) return;
    element.classList.remove('visible');
    element.textContent = '';
  }

  function clearFieldErrors(form) {
    form.querySelectorAll('.invalid').forEach((input) => input.classList.remove('invalid'));
    form.querySelectorAll('.form-error').forEach((error) => {
      error.textContent = '';
      error.classList.remove('visible');
    });
  }

  function showFieldErrors(form, errors = []) {
    for (const error of errors) {
      const field = form.querySelector(`[name="${CSS.escape(error.field)}"]`);
      if (field) {
        field.classList.add('invalid');
        const target = form.querySelector(`[data-error-for="${CSS.escape(error.field)}"]`);
        if (target) {
          target.textContent = error.message;
          target.classList.add('visible');
        }
      }
    }
    const first = form.querySelector('.invalid');
    first?.focus();
  }

  function posterCard(show, options = {}) {
    const title = show.movieName || 'Untitled';
    return `
      <article class="movie-card">
        <a href="${pagePath('movie-details.html')}?movie=${encodeURIComponent(title)}" aria-label="View ${escape(title)}">
          <div class="poster-wrap" data-title="${escape(title)}">
            ${show.posterUrl ? `<img src="${escape(show.posterUrl)}" alt="${escape(title)} poster" loading="lazy" data-poster>`
              : `<div class="poster-missing" data-title="${escape(title)}"></div>`}
            ${options.badge ? `<span class="poster-badge ${options.hot ? 'hot' : ''}">${escape(options.badge)}</span>` : ''}
          </div>
        </a>
        <div class="movie-card-body">
          <h3><a href="${pagePath('movie-details.html')}?movie=${encodeURIComponent(title)}">${escape(title)}</a></h3>
          <div class="movie-meta">
            <span>${escape(show.language || '—')}</span>
            <span class="dot-sep"></span>
            <span>${escape(show.genre || '—')}</span>
            <span class="dot-sep"></span>
            <span>${duration(show.duration)}</span>
          </div>
          <div class="movie-card-footer">
            <span>From <strong>${currency(show.ticketPrice)}</strong></span>
            <a class="all-link" href="/pages/shows.html?movie=${encodeURIComponent(title)}">Book →</a>
          </div>
        </div>
      </article>`;
  }

  function groupShowsByMovie(shows) {
    const groups = new Map();
    for (const show of shows) {
      const key = String(show.movieName || '').trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, { ...show, shows: [] });
      groups.get(key).shows.push(show);
    }
    for (const group of groups.values()) {
      group.shows.sort((a, b) => new Date(a.showTime) - new Date(b.showTime));
      const first = group.shows[0];
      group.title = first.movieName;
      group.nextShow = first.showTime;
      group.posterUrl = first.posterUrl;
      group.ticketPrice = Math.min(...group.shows.map((show) => show.ticketPrice));
    }
    return [...groups.values()];
  }

  function skeletonCards(count = 4, target = document.getElementById('main-content')) {
    if (!target) return;
    target.innerHTML = `
      <div class="movie-grid" aria-hidden="true">
        ${Array.from({ length: count }, () => `
          <div class="skeleton-card">
            <div class="skeleton skeleton-poster"></div>
            <div class="skeleton skeleton-line"></div>
            <div class="skeleton skeleton-line short"></div>
          </div>`).join('')}
      </div>`;
  }

  function emptyState({ icon = '◇', title = 'Nothing here yet', message = '', action = '' } = {}) {
    return `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">${escape(icon)}</div>
        <h3>${escape(title)}</h3>
        <p>${escape(message)}</p>
        ${action}
      </div>`;
  }

  function statusBadge(status) {
    const safe = ['active', 'cancelled', 'scheduled', 'completed'].includes(status) ? status : 'completed';
    return `<span class="status-badge ${safe}">${escape(status || 'unknown')}</span>`;
  }

  function countdownParts(deadline) {
    const diff = new Date(deadline).getTime() - Date.now();
    if (diff <= 0) return null;
    const totalSeconds = Math.floor(diff / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return { diff, hours, minutes, seconds, label: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${String(seconds).padStart(2, '0')}s` };
  }

  function bindPosterFallbacks() {
    document.addEventListener(
      'error',
      (event) => {
        const image = event.target;
        if (!(image instanceof HTMLImageElement) || !image.matches('[data-poster]')) return;
        const wrap = image.closest('.poster-wrap');
        if (wrap) {
          wrap.classList.add('poster-missing');
          image.remove();
        } else {
          image.style.visibility = 'hidden';
        }
      },
      true
    );
  }

  function setLoading(target, label = 'Loading…') {
    if (!target) return;
    target.innerHTML = `<div class="page-loader"><span class="spinner"></span><p>${escape(label)}</p></div>`;
  }

  bindPosterFallbacks();

  window.UI = {
    state,
    escape,
    isHome,
    pagePath,
    homePath,
    currency,
    dateTime,
    dateOnly,
    timeOnly,
    duration,
    initials,
    relativeTime,
    getQuery,
    safeNext,
    loginUrl,
    setFlash,
    consumeFlash,
    toast,
    confirmDialog,
    renderHeader,
    renderFooter,
    initLayout,
    setButtonLoading,
    showFormAlert,
    hideFormAlert,
    clearFieldErrors,
    showFieldErrors,
    posterCard,
    groupShowsByMovie,
    skeletonCards,
    emptyState,
    statusBadge,
    countdownParts,
    setLoading
  };
})();
