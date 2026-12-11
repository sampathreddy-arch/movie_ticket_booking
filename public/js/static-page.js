/* global UI */
(async function () {
  'use strict';
  await UI.initLayout();
  if (UI.getQuery('forbidden')) {
    const message = document.getElementById('errorMessage');
    if (message) {
      message.textContent =
        'Administrator access is required for that page. Sign in with an administrator account or return to the public site.';
    }
  }
})();
