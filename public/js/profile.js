/* global API, UI */
(async function () {
  'use strict';
  const signedIn = await UI.initLayout({ requireAuth: true });
  if (!signedIn) return;

  const root = document.getElementById('profilePage');
  let profile = signedIn;
  let stats = { activeBookings: 0, totalBookings: 0, totalSpent: 0 };

  function render() {
    root.innerHTML = `
      <section class="section-tight" style="padding-top:44px">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="eyebrow">Account</span>
              <h1 style="font-family:var(--font-display);font-size:clamp(2.8rem,6vw,4.8rem);font-weight:400;margin-bottom:4px">YOUR PROFILE</h1>
              <p class="text-muted">Manage your details and keep your booking account secure.</p>
            </div>
          </div>

          <div class="profile-grid">
            <aside class="profile-side">
              <div class="profile-avatar">${UI.escape(UI.initials(profile.name))}</div>
              <div>
                <h2>${UI.escape(profile.name)}</h2>
                <p>${UI.escape(profile.email)}</p>
                ${profile.role === 'admin' ? '<span class="status-badge scheduled">Administrator</span>' : '<span class="status-badge active">Verified member</span>'}
              </div>
              <div class="profile-side-meta">
                <div><span>Member since</span><strong>${UI.dateOnly(profile.createdAt)}</strong></div>
                <div><span>Phone</span><strong>${UI.escape(profile.phone || 'Not added')}</strong></div>
                <div><span>Active tickets</span><strong>${stats.activeBookings}</strong></div>
                <div><span>Total bookings</span><strong>${stats.totalBookings}</strong></div>
                <div><span>Active spend</span><strong>${UI.currency(stats.totalSpent)}</strong></div>
              </div>
              ${profile.role === 'admin' ? `<a class="btn btn-secondary btn-block mt-2" href="${UI.pagePath('admin-dashboard.html')}">Open admin dashboard</a>` : ''}
              <a class="btn btn-ghost btn-block mt-1" href="${UI.pagePath('my-bookings.html')}">View my bookings</a>
            </aside>

            <div class="profile-main">
              <section class="profile-form-card" aria-labelledby="detailsHeading">
                <h3 id="detailsHeading">Personal details</h3>
                <p>Update the name, email and phone number attached to your tickets.</p>
                <div class="form-alert" id="profileAlert" role="alert"></div>
                <form id="profileForm" novalidate>
                  <div class="form-row">
                    <div class="form-group">
                      <label for="profileName">Full name</label>
                      <input class="input" id="profileName" name="name" type="text" value="${UI.escape(profile.name)}" minlength="2" maxlength="80" required>
                      <p class="form-error" data-error-for="name"></p>
                    </div>
                    <div class="form-group">
                      <label for="profilePhone">Phone</label>
                      <input class="input" id="profilePhone" name="phone" type="tel" value="${UI.escape(profile.phone || '')}" maxlength="20" placeholder="+91 98765 43210">
                      <p class="form-error" data-error-for="phone"></p>
                    </div>
                  </div>
                  <div class="form-group">
                    <label for="profileEmail">Email address</label>
                    <input class="input" id="profileEmail" name="email" type="email" value="${UI.escape(profile.email)}" required>
                    <p class="form-error" data-error-for="email"></p>
                  </div>
                  <p class="form-hint mb-2">Account roles cannot be changed from the profile. Administrator accounts are created only by the seed script.</p>
                  <button class="btn btn-primary" id="saveProfile" type="submit">Save changes</button>
                </form>
              </section>

              <section class="profile-form-card" aria-labelledby="passwordHeading">
                <h3 id="passwordHeading">Password &amp; security</h3>
                <p>Your password is stored as a bcrypt hash. Enter your current password to choose a new one.</p>
                <div class="form-alert" id="passwordAlert" role="alert"></div>
                <form id="passwordForm" novalidate>
                  <div class="form-group">
                    <label for="currentPassword">Current password</label>
                    <input class="input" id="currentPassword" name="currentPassword" type="password" autocomplete="current-password" required>
                    <p class="form-error" data-error-for="currentPassword"></p>
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label for="newPassword">New password</label>
                      <input class="input" id="newPassword" name="password" type="password" autocomplete="new-password" placeholder="8+ characters" required>
                      <p class="form-error" data-error-for="password"></p>
                    </div>
                    <div class="form-group">
                      <label for="confirmNewPassword">Confirm new password</label>
                      <input class="input" id="confirmNewPassword" name="confirmPassword" type="password" autocomplete="new-password" required>
                      <p class="form-error" data-error-for="confirmPassword"></p>
                    </div>
                  </div>
                  <p class="form-hint mb-2">Use uppercase, lowercase and a number.</p>
                  <button class="btn btn-secondary" id="changePassword" type="submit">Update password</button>
                </form>
              </section>

              <section class="profile-form-card" aria-labelledby="dangerHeading">
                <h3 id="dangerHeading" style="color:#fca5a5">Danger zone</h3>
                <p>Deleting your account removes your profile. Historical bookings remain in the system for administration and audit purposes.</p>
                <button class="btn btn-danger" id="deleteAccount" type="button">Delete my account</button>
              </section>
            </div>
          </div>
        </div>
      </section>`;

    bind();
  }

  function updateHeaderAndState(user) {
    profile = user;
    UI.state.user = user;
    UI.renderHeader(user, '');
  }

  function bind() {
    const form = document.getElementById('profileForm');
    const alert = document.getElementById('profileAlert');
    const button = document.getElementById('saveProfile');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      UI.clearFieldErrors(form);
      UI.hideFormAlert(alert);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      if (name.length < 2) return UI.showFieldErrors(form, [{ field: 'name', message: 'Name must be at least 2 characters.' }]);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return UI.showFieldErrors(form, [{ field: 'email', message: 'Enter a valid email address.' }]);

      UI.setButtonLoading(button, true);
      try {
        const response = await API.put(`/users/${profile._id}`, {
          name,
          email,
          phone: form.phone.value.trim()
        });
        updateHeaderAndState(response.user);
        UI.showFormAlert(alert, 'Profile updated successfully.', 'success');
        render();
        UI.consumeFlash();
        UI.toast('Profile updated.', 'success');
      } catch (error) {
        UI.showFormAlert(alert, error.message);
        if (Array.isArray(error.details)) UI.showFieldErrors(form, error.details);
      } finally {
        UI.setButtonLoading(button, false);
      }
    });

    const passwordForm = document.getElementById('passwordForm');
    const passwordAlert = document.getElementById('passwordAlert');
    const passwordButton = document.getElementById('changePassword');
    passwordForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      UI.clearFieldErrors(passwordForm);
      UI.hideFormAlert(passwordAlert);
      const currentPassword = passwordForm.currentPassword.value;
      const password = passwordForm.password.value;
      const confirmPassword = passwordForm.confirmPassword.value;

      if (!currentPassword) return UI.showFieldErrors(passwordForm, [{ field: 'currentPassword', message: 'Enter your current password.' }]);
      if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
        return UI.showFieldErrors(passwordForm, [{ field: 'password', message: 'Use 8+ characters with uppercase, lowercase and a number.' }]);
      }
      if (password !== confirmPassword) return UI.showFieldErrors(passwordForm, [{ field: 'confirmPassword', message: 'Passwords do not match.' }]);

      UI.setButtonLoading(passwordButton, true);
      try {
        await API.put(`/users/${profile._id}`, { currentPassword, password });
        passwordForm.reset();
        UI.showFormAlert(passwordAlert, 'Password updated successfully.', 'success');
      } catch (error) {
        UI.showFormAlert(passwordAlert, error.message);
        if (Array.isArray(error.details)) UI.showFieldErrors(passwordForm, error.details);
      } finally {
        UI.setButtonLoading(passwordButton, false);
      }
    });

    document.getElementById('deleteAccount').addEventListener('click', async () => {
      const confirmed = await UI.confirmDialog({
        title: 'Delete your account?',
        message: 'This removes your profile and signs you out. Historical booking records are retained. This action cannot be undone.',
        confirmText: 'Delete account',
        danger: true
      });
      if (!confirmed) return;
      const deleteButton = document.getElementById('deleteAccount');
      UI.setButtonLoading(deleteButton, true);
      try {
        await API.delete(`/users/${profile._id}`);
        try { await API.post('/auth/logout'); } catch (_error) { /* session is already invalid */ }
        UI.setFlash('Your account has been deleted.', 'info');
        window.location.href = UI.pagePath('index.html');
      } catch (error) {
        UI.toast(error.message, 'error');
        UI.setButtonLoading(deleteButton, false);
      }
    });
  }

  try {
    const [userResponse, bookingsResponse] = await Promise.all([
      API.get(`/users/${signedIn._id}`),
      API.get('/bookings/my')
    ]);
    profile = userResponse.user;
    stats = {
      activeBookings: bookingsResponse.summary?.activeBookings || 0,
      totalBookings: bookingsResponse.summary?.totalBookings || 0,
      totalSpent: bookingsResponse.summary?.totalSpent || 0
    };
    render();
  } catch (error) {
    root.innerHTML = `<div class="section container">${UI.emptyState({
      icon: '!',
      title: 'Profile unavailable',
      message: error.message,
      action: '<button class="btn btn-secondary" type="button" id="retryProfile">Try again</button>'
    })}</div>`;
    document.getElementById('retryProfile')?.addEventListener('click', () => window.location.reload());
  }
})();
