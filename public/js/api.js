/**
 * Thin API client. Authentication uses the HttpOnly JWT cookie set by the
 * server, so no token is ever stored in localStorage. Page scripts call these
 * helpers and receive parsed JSON or a structured error.
 */
class ApiRequestError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.details = details;
  }
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

async function request(path, options = {}) {
  const { method = 'GET', body, query, timeout = 20000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const headers = { Accept: 'application/json' };

  if (body !== undefined) headers['Content-Type'] = 'application/json';

  try {
    const response = await fetch(`/api${path}${buildQuery(query)}`, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : { success: response.ok, message: await response.text() };

    if (!response.ok) {
      throw new ApiRequestError(
        payload.message || `Request failed (${response.status}).`,
        response.status,
        payload.errors
      );
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiRequestError('The request timed out. Check your connection and try again.', 0);
    }
    if (error instanceof ApiRequestError) throw error;
    throw new ApiRequestError(
      navigator.onLine === false
        ? 'You appear to be offline. Reconnect and try again.'
        : 'Unable to reach the server. Please try again.',
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

window.ApiRequestError = ApiRequestError;
window.API = {
  request,
  get: (path, options = {}) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options = {}) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => request(path, { ...options, method: 'DELETE' }),
  me: async () => {
    try {
      const response = await request('/auth/me', { timeout: 10000 });
      return response.user;
    } catch (error) {
      if (error.status === 401) return null;
      throw error;
    }
  },
  health: () => request('/health', { timeout: 8000 })
};
