/* global API, UI */
(async function () {
  'use strict';
  await UI.initLayout();

  const movieFilter = UI.getQuery('movie');
  const search = document.getElementById('showSearch');
  const theatreSelect = document.getElementById('showTheatre');
  const languageSelect = document.getElementById('showLanguage');
  const dateTabs = document.getElementById('showDateTabs');
  const results = document.getElementById('showResults');
  const countLabel = document.getElementById('showCount');
  let allShows = [];
  let selectedDate = 'all';
  let debounce = null;

  const dateKey = (value) => {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  function dateTabsMarkup() {
    const dates = [...new Set(allShows.map((show) => dateKey(show.showTime)))].sort();
    dateTabs.innerHTML = `
      <button class="date-tab ${selectedDate === 'all' ? 'active' : ''}" type="button" data-date="all">
        <strong>All</strong><span>Dates</span>
      </button>
      ${dates.map((date) => {
        const value = new Date(`${date}T12:00:00`);
        return `<button class="date-tab ${selectedDate === date ? 'active' : ''}" type="button" data-date="${date}">
          <strong>${value.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</strong>
          <span>${value.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
        </button>`;
      }).join('')}`;
    dateTabs.querySelectorAll('[data-date]').forEach((button) => {
      button.addEventListener('click', () => {
        selectedDate = button.dataset.date;
        dateTabsMarkup();
        render();
      });
    });
  }

  function isClosed(show) {
    const deadline = show.bookingDeadline ? new Date(show.bookingDeadline) : new Date(new Date(show.showTime).getTime() - 900000);
    return show.status !== 'scheduled' || deadline.getTime() <= Date.now();
  }

  function filteredShows() {
    const term = search.value.trim().toLowerCase();
    return allShows.filter((show) => {
      if (movieFilter && show.movieName.toLowerCase() !== movieFilter.toLowerCase()) return false;
      if (selectedDate !== 'all' && dateKey(show.showTime) !== selectedDate) return false;
      if (theatreSelect.value && show.theatreName !== theatreSelect.value) return false;
      if (languageSelect.value && show.language !== languageSelect.value) return false;
      if (term && !`${show.movieName} ${show.theatreName} ${show.genre} ${show.language}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }

  function render() {
    const shows = filteredShows();
    countLabel.textContent = `${shows.length} ${shows.length === 1 ? 'showtime' : 'showtimes'}${movieFilter ? ` for ${movieFilter}` : ''}`;

    if (!shows.length) {
      results.innerHTML = UI.emptyState({
        icon: '🕒',
        title: 'No showtimes match',
        message: 'Try another date, theatre or search term. New shows appear here as administrators schedule them.'
      });
      return;
    }

    const movies = UI.groupShowsByMovie(shows);
    results.innerHTML = movies.map((movie) => {
      const theatres = new Map();
      for (const show of movie.shows) {
        if (!theatres.has(show.theatreName)) theatres.set(show.theatreName, []);
        theatres.get(show.theatreName).push(show);
      }
      return `
        <div class="show-group">
          <div class="show-group-head">
            ${movie.posterUrl ? `<img class="show-group-thumb" src="${UI.escape(movie.posterUrl)}" alt="" loading="lazy" data-poster>` : `<span class="show-group-thumb" aria-hidden="true" style="display:grid;place-items:center;background:var(--surface-3)">🎬</span>`}
            <div>
              <h3><a href="${UI.pagePath('movie-details.html')}?movie=${encodeURIComponent(movie.movieName)}">${UI.escape(movie.movieName)}</a></h3>
              <p>${UI.escape(movie.genre)} · ${UI.escape(movie.language)} · ${UI.duration(movie.duration)}</p>
            </div>
          </div>
          ${[...theatres.entries()].map(([theatre, theatreShows]) => `
            <div class="theatre-block">
              <div class="theatre-info">
                <strong>${UI.escape(theatre)}</strong>
                <span>${UI.escape(theatreShows[0].screenNumber)} · ${UI.escape(theatreShows[0].language)}</span>
              </div>
              <div class="time-list">
                ${theatreShows.sort((a, b) => new Date(a.showTime) - new Date(b.showTime)).map((show) => {
                  const closed = isClosed(show);
                  return `<a class="time-pill ${closed ? 'closed' : ''}" href="${closed ? '#' : `${UI.pagePath('seats.html')}?show=${encodeURIComponent(show._id)}`}" ${closed ? 'aria-disabled="true" tabindex="-1"' : ''}>
                    <strong>${UI.timeOnly(show.showTime)}</strong>
                    <em>${closed ? 'Booking closed' : `${UI.dateOnly(show.showTime)} · ${UI.currency(show.ticketPrice)}`}</em>
                  </a>`;
                }).join('')}
              </div>
            </div>`).join('')}
        </div>`;
    }).join('');
  }

  try {
    const response = await API.get('/shows', { query: { limit: 100 } });
    allShows = (response.data || []).sort((a, b) => new Date(a.showTime) - new Date(b.showTime));

    if (!allShows.length) {
      results.innerHTML = UI.emptyState({
        icon: '🎟️',
        title: 'No shows scheduled',
        message: 'The catalogue is empty. Run npm run seed:admin and npm run seed:movies to add sample shows.',
        action: `<a class="btn btn-secondary" href="${UI.pagePath('about.html')}">Setup details</a>`
      });
      countLabel.textContent = '0 showtimes';
      return;
    }

    const theatres = [...new Set(allShows.map((show) => show.theatreName).filter(Boolean))].sort();
    const languages = [...new Set(allShows.map((show) => show.language).filter(Boolean))].sort();
    theatreSelect.insertAdjacentHTML('beforeend', theatres.map((item) => `<option value="${UI.escape(item)}">${UI.escape(item)}</option>`).join(''));
    languageSelect.insertAdjacentHTML('beforeend', languages.map((item) => `<option value="${UI.escape(item)}">${UI.escape(item)}</option>`).join(''));

    dateTabsMarkup();
    render();

    search.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(render, 250);
    });
    theatreSelect.addEventListener('change', render);
    languageSelect.addEventListener('change', render);
    document.getElementById('clearShowFilters').addEventListener('click', () => {
      search.value = '';
      theatreSelect.value = '';
      languageSelect.value = '';
      selectedDate = 'all';
      dateTabsMarkup();
      render();
    });
  } catch (error) {
    countLabel.textContent = 'Unable to load showtimes';
    results.innerHTML = UI.emptyState({
      icon: '!',
      title: 'Showtimes are unavailable',
      message: error.message,
      action: '<button class="btn btn-secondary" type="button" id="retryShows">Try again</button>'
    });
    document.getElementById('retryShows')?.addEventListener('click', () => window.location.reload());
  }
})();
