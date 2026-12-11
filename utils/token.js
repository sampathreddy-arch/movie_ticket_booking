const jwt = require('jsonwebtoken');

/**
 * Manish (252U1R7070) - Checkpoint 3 and Y. Navadeep (252U1R7100) - Checkpoint 4.
 * Tokens are signed with a secret from .env and loaded into an HttpOnly cookie
 * for the browser. Bearer tokens are also accepted so Postman/API clients work.
 */
function signToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  };
}

/**
 * The JWT determines the cookie lifetime. Decoding is safe here because the
 * token was just signed by this server.
 */
function setAuthCookie(res, token) {
  const decoded = jwt.decode(token);
  const maxAge = decoded?.exp ? decoded.exp * 1000 - Date.now() : 24 * 60 * 60 * 1000;
  res.cookie('token', token, { ...cookieOptions(), maxAge: Math.max(maxAge, 1000) });
}

function clearAuthCookie(res) {
  res.clearCookie('token', cookieOptions());
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

module.exports = { signToken, setAuthCookie, clearAuthCookie, getBearerToken };
