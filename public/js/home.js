/* global API, UI */
(async function () {
  'use strict';
  await UI.initLayout();

  const moviesTarget = document.getElementById('homeMovies');
  const nextTarget = document.getElementById('nextShows');

  try {
    const response = await API.get('/shows', { query: { limit: 100 } });
    const shows = response.data || [];
    const movies = UI.groupShowsByMovie(shows);

    document.getElementById('heroMovies').textContent = movies.length;
    document.getElementById('heroShows').textContent = shows.length;
    document.getElementById('heroTheatres').textContent = new Set(shows.map((show) => show.theatreName)).size;

    if (!movies.length) {
      moviesTarget.innerHTML = UI.emptyState({
        icon: '🎬',
        title: 'No movies are showing yet',
        message: 'Run the admin and movie seed scripts to load the sample catalogue.',
        action: `<a class="btn btn-primary" href="${UI.pagePath('about.html')}">View setup guide</a>`
      });
    } else {
      moviesTarget.innerHTML = `<div class="movie-grid">${movies.slice(0, 8).map((movie) =>
        UI.posterCard(movie, { badge: 'Now showing', hot: movies.indexOf(movie) === 0 })
      ).join('')}</div>`;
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
            <h3>Upcoming near you</h3>
            <p>Server-verified showtimes and live seat availability</p>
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
