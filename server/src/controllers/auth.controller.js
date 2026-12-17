// Contrôleur d'authentification : inscription, connexion, session et profil.
import bcrypt from 'bcryptjs';
import { cookieOptions, config } from '../config.js';
import { store, accountLevelFromXp } from '../store.js';
import { signToken } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[\p{L}0-9_-]{3,20}$/u;

// Validation commune côté serveur (le client valide aussi, mais on ne lui fait pas confiance).
export function validateCredentials({ username, email, password }, { requireUsername }) {
  const errors = {};
  if (requireUsername) {
    if (!username || !USERNAME_RE.test(username)) {
      errors.username = 'Le nom de joueur doit faire 3 à 20 caractères (lettres, chiffres, _ ou -).';
    }
  }
  if (!email || !EMAIL_RE.test(email)) {
    errors.email = 'Veuillez saisir une adresse e-mail valide.';
  }
  if (!password || password.length < 8) {
    errors.password = 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  return errors;
}

export async function register(req, res) {
  const { username, email, password } = req.body || {};
  const errors = validateCredentials({ username, email, password }, { requireUsername: true });
  if (Object.keys(errors).length) {
    return res.status(400).json({ error: 'Données invalides.', fields: errors, code: 'VALIDATION' });
  }
  const existing = await store.findUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'Un compte existe déjà avec cet e-mail.', code: 'EMAIL_TAKEN' });
  }
  const passwordHash = await bcrypt.hash(password, 12); // jamais stocké en clair
  const user = await store.createUser({ username, email: email.toLowerCase(), passwordHash });
  const token = signToken(user);
  res.cookie(config.cookieName, token, cookieOptions());
  logger.info(`Nouveau compte créé : ${user.username}`);
  return res.status(201).json({ user: { id: user.id, username: user.username, email: user.email } });
}

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail et mot de passe requis.', code: 'VALIDATION' });
  }
  const user = await store.findUserByEmail(email);
  // Message volontairement identique pour ne pas révéler l'existence d'un compte.
  const invalid = () => res.status(401).json({ error: 'Identifiants incorrects.', code: 'INVALID_CREDENTIALS' });
  if (!user) return invalid();
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return invalid();

  const token = signToken(user);
  res.cookie(config.cookieName, token, cookieOptions());
  return res.json({ user: { id: user.id, username: user.username, email: user.email } });
}

export function logout(req, res) {
  res.clearCookie(config.cookieName, { ...cookieOptions(), maxAge: 0 });
  return res.json({ ok: true });
}

// Session courante (utilisée par le client au démarrage).
export async function me(req, res) {
  const user = await store.findUserById(req.user.id);
  if (!user) return res.status(401).json({ error: 'Session invalide.', code: 'AUTH_REQUIRED' });
  return res.json({ user: { id: user.id, username: user.username, email: user.email } });
}

// Profil complet : niveau de compte, avatar, cosmétiques, historique résumé.
export async function profile(req, res) {
  const userId = req.user.id;
  const user = await store.findUserById(userId);
  const prof = await store.getProfile(userId);
  const owned = await store.getOwnedCosmetics(userId);
  const lv = accountLevelFromXp(prof.xp || 0);
  return res.json({
    user: { id: user.id, username: user.username, email: user.email },
    profile: {
      level: lv.level,
      xp: prof.xp || 0,
      xpInLevel: lv.xpInLevel,
      xpToNext: lv.xpToNext,
      avatar: prof.avatar || 'avatar-veilleur',
      gamesPlayed: prof.gamesPlayed || 0,
      wins: prof.wins || 0,
      losses: prof.losses || 0,
      cosmetics: owned,
    },
  });
}

// Liste de tous les cosmétiques existants (pour la Collection).
export async function cosmetics(_req, res) {
  return res.json({ cosmetics: await store.listCosmetics() });
}

// Équiper un avatar de profil.
export async function equipAvatar(req, res) {
  const { code } = req.body || {};
  const owned = await store.getOwnedCosmetics(req.user.id);
  if (!owned.some((c) => c.code === code)) {
    return res.status(403).json({ error: 'Cosmétique non possédé.', code: 'NOT_OWNED' });
  }
  await store.equipAvatar(req.user.id, code);
  return res.json({ ok: true });
}

// Équiper un skin sur une unité.
export async function equipSkin(req, res) {
  const { code, unitId } = req.body || {};
  const owned = await store.getOwnedCosmetics(req.user.id);
  if (!owned.some((c) => c.code === code)) {
    return res.status(403).json({ error: 'Cosmétique non possédé.', code: 'NOT_OWNED' });
  }
  await store.equipSkin(req.user.id, code, unitId || null);
  return res.json({ ok: true });
}
