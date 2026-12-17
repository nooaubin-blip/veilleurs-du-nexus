// Lecture et normalisation de la configuration à partir des variables d'environnement.
import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-a-remplacer-en-production',
  // Une DATABASE_URL vide désactive Prisma et bascule sur le stockage en mémoire.
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  botFillDelayMs: Number(process.env.BOT_FILL_DELAY_MS || 15000),

  // Nom du cookie de session.
  cookieName: 'nexus_token',
  // Durée de vie du jeton (7 jours).
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
};

// Options du cookie HttpOnly, plus strictes en production.
export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: config.sessionTtlMs,
    path: '/',
  };
}

// Avertissement si le secret par défaut est utilisé en production.
if (isProd && config.jwtSecret === 'dev-secret-a-remplacer-en-production') {
  // eslint-disable-next-line no-console
  console.warn('[config] ATTENTION : JWT_SECRET par défaut en production. Changez-le !');
}
