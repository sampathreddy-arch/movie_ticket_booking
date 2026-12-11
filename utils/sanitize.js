/**
 * Varun Kumar (252U1R7094) - Checkpoint 6.
 * Defensive sanitization against MongoDB operator injection. Destructive keys
 * are removed from request bodies, params and queries before controllers see them.
 */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clean(value, depth = 0) {
  if (depth > 20) return undefined;

  if (Array.isArray(value)) {
    return value.map((item) => clean(item, depth + 1));
  }

  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const output = {};
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) continue;
      output[key] = clean(child, depth + 1);
    }
    return output;
  }

  return value;
}

function mongoSanitize(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = clean(req.body);
  if (req.params && typeof req.params === 'object') req.params = clean(req.params);
  if (req.query && typeof req.query === 'object') {
    const cleanedQuery = clean(req.query);
    // Express 5 makes req.query a getter; this assignment is intentionally
    // limited to Express 4 (the version used by this project).
    try {
      req.query = cleanedQuery;
    } catch (_error) {
      // Ignore read-only query objects; validation still rejects unexpected keys.
    }
  }
  next();
}

/** Escape user text before it is placed into an HTML string. */
function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Strip HTML tags from stored plain-text fields. */
function stripTags(value) {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value;
}

module.exports = { mongoSanitize, escapeHtml, stripTags };
