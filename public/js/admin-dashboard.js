/* global API, UI, Admin */
(async function () {
  'use strict';
  const user = await Admin.init({
    active: 'dashboard',
    title: 'Dashboard',
    subtitle: 'Monitor the cinema operation in real time'
  });
  if (!user) return;

  const statsGrid = document.getElementById('statsGrid');

  const icons = {
    users: '◈',
    shows: '◫',
    bookings: '🎟',
    value: '₹',
    seats: '◍'
  };

  function statCard(label, value, foot, icon) {
    return `<div class="stat-card">
      <div class="stat-card-label"><span aria-hidden="true">${icon}</span> ${UI.escape(label)}</div>
      <div class="stat-card-value">${value}</div>
      <div class="stat-card-foot">${UI.escape(foot)}</div>
    </div>`;
  }

  function renderRevenue(points) {
    const target = document.getElementById('revenueChart');
    if (!target) return;
    if (!points.length) {
      target.innerHTML = `<div class="empty-state" style="padding:30px"><p class="text-muted" style="margin:0">No booking revenue recorded in the last 30 days.</p></div>`;
      return;
    }
    const recent = points.slice(-12);
    const max = Math.max(...recent.map((item) => item.revenue), 1);
    target.innerHTML = `
      <div class="chart" role="img" aria-label="Revenue chart">
        ${recent.map((item) => `
          <div class="chart-col" title="${UI.escape(item._id)}: ${UI.currency(item.revenue)}">
            <span>${UI.currency(item.revenue)}</span>
            <div class="chart-bar" style="height:${Math.max((item.revenue / max) * 115, 4)}px"></div>
            <small>${new Date(`${item._id}T12:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</small>
          </div>`).join('')}
      </div>`;
  }

  function renderActivity(items) {
    const target = document.getElementById('recentActivity');
    if (!items.length) {
      target.innerHTML = '<p class="text-muted" style="font-size:.75rem;margin:0">No activity recorded yet.</p>';
      return;
    }
    target.innerHTML = items.map((item) => `
      <div class="activity-item">
        <span class="activity-dot ${['booking', 'user', 'show'].includes(item.type) ? item.type : 'show'}" aria-hidden="true">${item.type === 'booking' ? '🎟' : item.type === 'user' ? '◈' : '◫'}</span>
        <div class="activity-copy">
          <strong>${UI.escape(item.title)}</strong>
          <p>${UI.escape(item.description)}</p>
          <time>${UI.relativeTime(item.time)}</time>
        </div>
      </div>`).join('');
  }

  function renderTopMovies(movies) {
    const target = document.getElementById('topMovies');
    if (!movies.length) {
      target.innerHTML = '<p class="text-muted" style="font-size:.75rem;margin:0">No active bookings yet. Top movies will appear here.</p>';
      return;
    }
    target.innerHTML = `<div class="top-list">${movies.map((movie, index) => `
      <div class="top-list-item">
        <span class="top-rank">${index + 1}</span>
        <div class="top-copy"><strong>${UI.escape(movie._id)}</strong><small>${movie.seats} seats booked</small></div>
        <span class="top-value">${UI.currency(movie.revenue)}</span>
      </div>`).join('')}</div>`;
  }

  function renderOccupancy(rows) {
    const body = document.getElementById('occupancyBody');
    if (!rows.length) {
      body.innerHTML = Admin.tableEmpty(6, 'No upcoming shows to display.');
      return;
    }
    body.innerHTML = rows.map((show) => `
      <tr>
        <td><strong>${UI.escape(show.movieName)}</strong></td>
        <td>${UI.escape(show.theatreName)}</td>
        <td>${UI.dateTime(show.showTime)}</td>
        <td>${show.bookedSeats}</td>
        <td>${show.totalSeats}</td>
        <td>
          <div class="flex items-center gap-1">
            <div style="width:80px;height:5px;border-radius:999px;background:var(--surface-3);overflow:hidden">
              <div style="height:100%;width:${Math.min(show.occupancyPercent, 100)}%;background:linear-gradient(90deg,var(--accent),var(--accent-bright))"></div>
            </div>
            <span style="font-size:.67rem">${show.occupancyPercent}%</span>
          </div>
        </td>
      </tr>`).join('');
  }

  try {
    const [dashboard, reports] = await Promise.all([
      API.get('/admin/dashboard'),
      API.get('/admin/reports')
    ]);
    const stats = dashboard.stats;

    statsGrid.innerHTML = [
      statCard('Registered users', stats.totalUsers, `${stats.totalAdmins} administrator account(s)`, icons.users),
      statCard('Scheduled shows', stats.totalShows, `${stats.upcomingShows} upcoming`, icons.shows),
      statCard('Active bookings', stats.totalBookings, `${stats.activeSeatReservations} seats reserved`, icons.bookings),
      statCard('Booking value', UI.currency(stats.totalBookingValue), 'Active reservations only', icons.value),
      statCard('Available seats', stats.totalAvailableSeats, `of ${stats.upcomingShowSeatCapacity} upcoming seats`, icons.seats)
    ].join('');

    renderRevenue(reports.reports.revenueByDay || []);
    renderActivity(stats.recentActivity || []);
    renderTopMovies(reports.reports.topMovies || []);
    renderOccupancy(reports.reports.occupancy || []);
  } catch (error) {
    Admin.showApiError(error);
    statsGrid.innerHTML = `<div class="admin-panel" style="grid-column:1/-1;padding:24px">${UI.emptyState({
      icon: '!',
      title: 'Dashboard data unavailable',
      message: error.message,
      action: '<button class="btn btn-secondary" type="button" id="retryDashboard">Try again</button>'
    })}</div>`;
    document.getElementById('retryDashboard')?.addEventListener('click', () => window.location.reload());
  }
})();
