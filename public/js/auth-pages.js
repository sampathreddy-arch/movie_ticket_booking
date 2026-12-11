/* global API, UI */
(function () {
  'use strict';

  const next = UI.safeNext(UI.getQuery('next'), '');

  function setLink(id, target) {
    const link = document.getElementById(id);
    if (!link) return;
    const base = target || UI.pagePath('index.html');
    if (!next) {
      link.href = base;
      return;
    }
    const url = new URL(base, window.location.href);
    url.searchParams.set('next', next);
    link.href = url.pathname + url.search;
  }

  document.querySelectorAll('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.togglePassword);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      button.textContent = showing ? 'Show' : 'Hide';
    });
  });

  async function init() {
    const user = await UI.initLayout();
    if (!user) return;

    if (user.role === 'admin') {
      window.location.replace(next || UI.pagePath('admin-dashboard.html'));
      return;
    }
    // A signed-in user visiting the auth screens can continue.
    if (document.body.dataset.nav === 'login' || document.body.dataset.nav === 'register') {
      UI.setFlash(`You are already signed in as ${user.name}.`, 'info');
      window.location.replace(next || UI.pagePath('index.html'));
    }
  }

  function handleApiError(form, alert, error) {
    UI.showFormAlert(alert, error.message);
    if (Array.isArray(error.details)) UI.showFieldErrors(form, error.details);
  }

  function bindLogin() {
    const form = document.getElementById('loginForm');
    if (!form) return;
    const alert = document.getElementById('loginAlert');
    const button = document.getElementById('loginButton');
    setLink('registerLink', UI.pagePath('register.html'));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      UI.clearFieldErrors(form);
      UI.hideFormAlert(alert);
      const email = form.email.value.trim();
      const password = form.password.value;
      if (!email || !password) {
        UI.showFormAlert(alert, 'Enter your email address and password.');
        (!email ? form.email : form.password).focus();
        return;
      }
      UI.setButtonLoading(button, true);
      try {
        const response = await API.post('/auth/login', { email, password });
        UI.setFlash(`Welcome back, ${response.user.name}.`, 'success');
        const destination = next || (response.user.role === 'admin'
          ? UI.pagePath('admin-dashboard.html')
          : UI.pagePath('my-bookings.html'));
        window.location.href = destination;
      } catch (error) {
        handleApiError(form, alert, error);
        UI.setButtonLoading(button, false);
      }
    });
  }

  function bindRegister() {
    const form = document.getElementById('registerForm');
    if (!form) return;
    const alert = document.getElementById('registerAlert');
    const button = document.getElementById('registerButton');
    const termsError = document.getElementById('termsError');
    setLink('loginLink', UI.pagePath('login.html'));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      UI.clearFieldErrors(form);
      UI.hideFormAlert(alert);
      termsError.classList.remove('visible');
      termsError.textContent = '';

      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const phone = form.phone.value.trim();
      const password = form.password.value;
      const confirmPassword = form.confirmPassword.value;

      if (!name || name.length < 2) {
        UI.showFieldErrors(form, [{ field: 'name', message: 'Name must be at least 2 characters.' }]);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        UI.showFieldErrors(form, [{ field: 'email', message: 'Enter a valid email address.' }]);
        return;
      }
      if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
        UI.showFieldErrors(form, [{ field: 'password', message: 'Use 8+ characters with uppercase, lowercase and a number.' }]);
        return;
      }
      if (password !== confirmPassword) {
        UI.showFieldErrors(form, [{ field: 'confirmPassword', message: 'Passwords do not match.' }]);
        return;
      }
      if (!form.confirmPassword || !document.getElementById('registerTerms').checked) {
        termsError.textContent = 'Please confirm the academic demo notice.';
        termsError.classList.add('visible');
        return;
      }

      UI.setButtonLoading(button, true);
      try {
        await API.post('/auth/register', { name, email, phone, password });
        UI.setFlash('Account created. You are now signed in.', 'success');
        window.location.href = next || UI.pagePath('movies.html');
      } catch (error) {
        handleApiError(form, alert, error);
        UI.setButtonLoading(button, false);
      }
    });
  }

  // UI.initLayout needs to complete before redirecting signed-in visitors.
  init().catch(() => {});
  bindLogin();
  bindRegister();
})();
