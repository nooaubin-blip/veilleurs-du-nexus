// Helpers d'authentification : signature/vérification du jeton et décorateur de requête.
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  // Le jeton ne contient que l'identifiant et le nom, jamais le mot de passe.
  return jwt.sign({ uid: user.id, username: user.username }, config.jwtSecret, {
    expiresIn: '7d',
  });
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (!payload || !payload.uid) return null;
    return { id: payload.uid, username: payload.username };
  } catch {
    return null;
  }
}

// Lit le jeton depuis les cookies (HTTP) ou depuis le handshake Socket.IO.
export function userFromCookieHeader(cookieHeader) {
  if (!cookieHeader) return null;
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map((part) => {
      const idx = part.indexOf('=');
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      return [k, v];
    }),
  );
  const token = cookies[config.cookieName];
  if (!token) return null;
  return verifyToken(token);
}

// Middleware Express : protège les routes nécessitant une session.
export function requireAuth(req, res, next) {
  const token = req.cookies?.[config.cookieName];
  const user = token ? verifyToken(token) : null;
  if (!user) {
    return res.status(401).json({ error: 'Authentification requise.', code: 'AUTH_REQUIRED' });
  }
  req.user = user;
  next();
}
