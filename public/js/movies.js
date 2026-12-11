/* global API, UI */
(async function () {
  'use strict';
  await UI.initLayout();

  const form = document.getElementById('movieFilters');
  const search = document.getElementById('movieSearch');
  const language = document.getElementById('languageFilter');
  const genre = document.getElementById('genreFilter');
  const sort = document.getElementById('sortFilter');
  const count = document.getElementById('movieCount');
  const results = document.getElementById('movieResults');
  let debounce = null;

  function renderSkeletons() {
    results.innerHTML = `
      <div class="movie-grid" aria-hidden="true">
        ${Array.from({ length: 8 }, () => `
          <div class="skeleton-card">
            <div class="skeleton skeleton-poster"></div>
            <div class="skeleton skeleton-line"></div>
            <div class="skeleton skeleton-line short"></div>
          </div>`).join('')}
      </div>`;
  }

  async function loadFacets() {
    try {
      const response = await API.get('/shows', { query: { limit: 100 } });
      const shows = response.data || [];
      const languages = [...new Set(shows.map((show) => show.language).filter(Boolean))].sort();
      const genres = [...new Set(shows.flatMap((show) => String(show.genre || '').split(/\s*\/\s*/)).filter(Boolean))].sort();
      language.insertAdjacentHTML('beforeend', languages.map((item) => `<option value="${UI.escape(item)}">${UI.escape(item)}</option>`).join(''));
      genre.insertAdjacentHTML('beforeend', genres.map((item) => `<option value="${UI.escape(item)}">${UI.escape(item)}</option>`).join(''));
    } catch (_error) {
      // Facets are helpful but not essential; the filtered request reports errors.
    }
  }

  async function loadMovies() {
    renderSkeletons();
    count.textContent = 'Loading movies…';
    try {
      const response = await API.get('/shows', {
        query: {
          search: search.value.trim(),
          language: language.value,
          genre: genre.value,
          limit: 100
        }
      });
      const movies = UI.groupShowsByMovie(response.data || []);
      if (sort.value === 'price') movies.sort((a, b) => a.ticketPrice - b.ticketPrice);
      else if (sort.value === 'title') movies.sort((a, b) => a.movieName.localeCompare(b.movieName));
      else movies.sort((a, b) => new Date(a.nextShow) - new Date(b.nextShow));

      count.textContent = `${movies.length} ${movies.length === 1 ? 'movie' : 'movies'} found`;
      if (!movies.length) {
        results.innerHTML = UI.emptyState({
          icon: '🔍',
          title: 'No movies match those filters',
          message: 'Try another language or genre, or clear the filters to see the full catalogue.',
          action: '<button class="btn btn-secondary" type="button" id="emptyClear">Clear filters</button>'
        });
        document.getElementById('emptyClear')?.addEventListener('click', clearFilters);
        return;
      }

      results.innerHTML = `<div class="movie-grid">${movies.map((movie, index) =>
        UI.posterCard(movie, {
          badge: index === 0 ? 'Featured' : 'In cinemas',
          hot: index === 0
        })
      ).join('')}</div>`;
    } catch (error) {
      count.textContent = 'Unable to load movies';
      results.innerHTML = UI.emptyState({
        icon: '!',
        title: 'The catalogue could not be loaded',
        message: error.message,
        action: '<button class="btn btn-secondary" type="button" id="retryMovies">Try again</button>'
      });
      document.getElementById('retryMovies')?.addEventListener('click', loadMovies);
    }
  }

  function clearFilters() {
    search.value = '';
    language.value = '';
    genre.value = '';
    sort.value = 'soonest';
    loadMovies();
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(loadMovies, 350);
  });
  [language, genre, sort].forEach((control) => control.addEventListener('change', loadMovies));
  document.getElementById('clearFilters').addEventListener('click', clearFilters);

  await loadFacets();
  await loadMovies();
})();
