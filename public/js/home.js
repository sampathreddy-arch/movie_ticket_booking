/* global API, UI */
(async function () {
  'use strict';
  await UI.initLayout();

  const moviesTarget = document.getElementById('homeMovies');
  const nextTarget = document.getElementById('nextShows');

  try {
    const response = await API.get('/shows', { query: { limit: 100 } });
    // Older Atlas demo shows use the original SVG filenames.
    const shows = (response.data || []).map(show => {
      if (/^\/images\/posters\/(crimson-route|echoes-tomorrow|last-horizon|midnight-protocol|monsoon-letters|neon-city|silent-orbit|wildfire-season)\.svg$/.test(show.posterUrl)) {
        return { ...show, posterUrl: show.posterUrl.replace(/\.svg$/, '.jpg') };
      }
      return show;
    });
    const movies = UI.groupShowsByMovie(shows);

    const banner = document.getElementById('spotlight');
    const featured = [...movies].sort((a, b) =>
      Number(b.posterUrl === '/images/posters/last-horizon.jpg') -
      Number(a.posterUrl === '/images/posters/last-horizon.jpg')).slice(0, 5);
    let index = 0;
    function feature(step) {
      index = (index + step + featured.length) % featured.length;
      const film = featured[index];
      const title = encodeURIComponent(film.movieName);
      const horizon = film.posterUrl === '/images/posters/last-horizon.jpg';
      const artwork = horizon ? '/images/horizon.png' : film.posterUrl;
      banner.classList.toggle('portrait', !horizon);
      banner.style.setProperty('--art', artwork ? 'url(' + JSON.stringify(artwork) + ')' : 'none');
      const copy = document.getElementById('featureCopy');
      copy.innerHTML = `
        <div class="feature-label">Featured movie</div>
        <h1>${UI.escape(film.movieName)}</h1>
        <div class="film-facts">${UI.escape(film.genre)} <b>•</b> ${UI.duration(film.duration)} <b>•</b> ${UI.escape(film.language)}</div>
        <p>${UI.escape(film.description)}</p>
        <div class="feature-actions">
          <a class="btn btn-primary" href="/pages/shows.html?movie=${title}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 2v4m0 2v3"/></svg>Book Tickets</a>
          <a class="btn btn-secondary" href="/pages/movie-details.html?movie=${title}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v2"/></svg>More Info</a>
        </div>`;
      document.getElementById('position').innerHTML = featured.map((_, i) =>
        i === index ? '<i class="current"></i>' : '<i></i>').join('');
    }
    banner.hidden = !movies.length;
    if (movies.length) {
      feature(0);
      document.querySelector('.feature-controls').hidden = featured.length < 2;
      document.getElementById('previousFilm').onclick = () => feature(-1);
      document.getElementById('nextFilm').onclick = () => feature(1);
    }
    if (!movies.length) {
      moviesTarget.innerHTML = UI.emptyState({
        icon: '🎬',
        title: 'No movies are showing yet',
        message: 'Run the admin and movie seed scripts to load the sample catalogue.',
        action: `<a class="btn btn-primary" href="${UI.pagePath('about.html')}">View setup guide</a>`
      });
    } else {
      moviesTarget.innerHTML = `<div class="movie-grid">${movies.slice(0, 8).map(movie => UI.posterCard(movie)).join('')}</div>`;
    }

    const nextShows = [...shows].sort((a, b) => new Date(a.showTime) - new Date(b.showTime)).slice(0, 5);
    if (!nextShows.length) {
      nextTarget.innerHTML = UI.emptyState({
        icon: '🕒',
        title: 'No upcoming shows',
        message: 'New showtimes will appear here as soon as an administrator schedules them.'
      });
    } else {
      nextTarget.innerHTML = `
        <div class="show-group-head">
          <div>
            <h3>Upcoming shows</h3>
            <p>Live seat availability</p>
          </div>
        </div>
        ${nextShows.map((show) => `
          <div class="theatre-block">
            <div class="theatre-info">
              <strong>${UI.escape(show.movieName)}</strong>
              <span>${UI.escape(show.theatreName)} · ${UI.escape(show.screenNumber)}</span>
            </div>
            <div class="time-list">
              <a class="time-pill" href="${UI.pagePath('seats.html')}?show=${encodeURIComponent(show._id)}">
                <strong>${UI.timeOnly(show.showTime)}</strong>
                <em>${UI.dateOnly(show.showTime)} · ${UI.currency(show.ticketPrice)}</em>
              </a>
            </div>
          </div>`).join('')}`;
    }
  } catch (error) {
    document.getElementById('spotlight').hidden = true;
    moviesTarget.innerHTML = UI.emptyState({
      icon: '!',
      title: 'Could not load the catalogue',
      message: error.message,
      action: `<button class="btn btn-secondary" type="button" id="retryCatalogue">Try again</button>`
    });
    document.getElementById('retryCatalogue')?.addEventListener('click', () => window.location.reload());
    nextTarget.innerHTML = '';
  }
})();
