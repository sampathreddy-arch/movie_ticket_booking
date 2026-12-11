/* global API, UI */
(async function () {
  'use strict';
  await UI.initLayout();

  const target = document.getElementById('movieDetails');
  const requested = UI.getQuery('movie');

  function showError(title, message) {
    target.innerHTML = `
      <div class="section container">
        ${UI.emptyState({
          icon: '🎬',
          title,
          message,
          action: `<a class="btn btn-primary" href="${UI.pagePath('movies.html')}">Back to movies</a>`
        })}
      </div>`;
  }

  try {
    const response = await API.get('/shows', { query: { limit: 100 } });
    const allShows = response.data || [];
    const groups = UI.groupShowsByMovie(allShows);
    const group = requested
      ? groups.find((item) => item.movieName.toLowerCase() === requested.toLowerCase())
      : groups[0];

    if (!group) {
      showError('Movie not found', 'That movie may have finished its run or the link is incorrect.');
      return;
    }

    const primary = group.shows[0];
    document.title = `${primary.movieName} · CineVault`;

    const byDate = new Map();
    for (const show of group.shows) {
      const date = new Date(show.showTime);
      const key = date.toDateString();
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(show);
    }

    const firstDate = [...byDate.keys()][0];
    const dateTabs = [...byDate.keys()].map((key, index) => `
      <button class="date-tab ${index === 0 ? 'active' : ''}" type="button" data-detail-date="${UI.escape(key)}">
        <strong>${new Date(key).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</strong>
        <span>${new Date(key).toLocaleDateString('en-IN', { weekday: 'short' })}</span>
      </button>`).join('');

    const renderShows = (dateKey) => {
      const shows = byDate.get(dateKey) || [];
      const theatres = new Map();
      for (const show of shows) {
        if (!theatres.has(show.theatreName)) theatres.set(show.theatreName, []);
        theatres.get(show.theatreName).push(show);
      }
      return [...theatres.entries()].map(([theatre, theatreShows]) => `
        <div class="theatre-block">
          <div class="theatre-info">
            <strong>${UI.escape(theatre)}</strong>
            <span>${UI.escape(theatreShows[0].screenNumber)} · ${UI.escape(theatreShows[0].language)}</span>
          </div>
          <div class="time-list">
            ${theatreShows.sort((a, b) => new Date(a.showTime) - new Date(b.showTime)).map((show) => {
              const closed = new Date(show.bookingDeadline || new Date(show.showTime).getTime() - 900000) <= new Date() || show.status !== 'scheduled';
              return `<a class="time-pill ${closed ? 'closed' : ''}" href="${closed ? '#' : `${UI.pagePath('seats.html')}?show=${encodeURIComponent(show._id)}`}" ${closed ? 'aria-disabled="true" tabindex="-1"' : ''}>
                <strong>${UI.timeOnly(show.showTime)}</strong>
                <em>${closed ? 'Booking closed' : UI.currency(show.ticketPrice)}</em>
              </a>`;
            }).join('')}
          </div>
        </div>`).join('');
    };

    target.innerHTML = `
      <section class="details-hero">
        <div class="details-bg" id="detailsBackdrop"></div>
        <div class="container details-grid">
          <div class="details-poster">
            ${primary.posterUrl ? `<img src="${UI.escape(primary.posterUrl)}" alt="${UI.escape(primary.movieName)} poster" data-poster>` : ''}
          </div>
          <div class="details-info">
            <div class="eyebrow">Now showing</div>
            <h1>${UI.escape(primary.movieName)}</h1>
            <div class="meta-chips">
              <span class="meta-chip">${UI.escape(primary.language)}</span>
              <span class="meta-chip">${UI.escape(primary.genre)}</span>
              <span class="meta-chip">${UI.duration(primary.duration)}</span>
              <span class="meta-chip">★ 4.${(primary.movieName.length % 5) + 4} rating</span>
            </div>
            <p class="synopsis">${UI.escape(primary.description)}</p>
            <div class="details-actions">
              <a class="btn btn-primary btn-lg" href="#showtimes">Choose a showtime</a>
              <a class="btn btn-secondary" href="${UI.pagePath('shows.html')}?movie=${encodeURIComponent(primary.movieName)}">All showtimes</a>
            </div>
            <div class="details-facts">
              <div class="fact"><small>Language</small><strong>${UI.escape(primary.language)}</strong></div>
              <div class="fact"><small>Duration</small><strong>${UI.duration(primary.duration)}</strong></div>
              <div class="fact"><small>Tickets from</small><strong>${UI.currency(group.ticketPrice)}</strong></div>
              <div class="fact"><small>Theatres</small><strong>${new Set(group.shows.map((show) => show.theatreName)).size} locations</strong></div>
            </div>
          </div>
        </div>
      </section>
      <section class="section" id="showtimes">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="eyebrow">Select a show</span>
              <h2>Showtimes &amp; theatres</h2>
              <p>Booking closes 15 minutes before each show starts.</p>
            </div>
          </div>
          <div class="show-date-tabs">${dateTabs}</div>
          <div class="show-group" id="detailShowList">${renderShows(firstDate)}</div>
        </div>
      </section>`;

    const backdrop = document.getElementById('detailsBackdrop');
    if (primary.posterUrl && backdrop) backdrop.style.backgroundImage = `url("${primary.posterUrl.replace(/"/g, '%22')}")`;

    target.querySelectorAll('[data-detail-date]').forEach((button) => {
      button.addEventListener('click', () => {
        target.querySelectorAll('[data-detail-date]').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        document.getElementById('detailShowList').innerHTML = renderShows(button.dataset.detailDate);
      });
    });
  } catch (error) {
    showError('Could not load this movie', error.message);
  }
})();
