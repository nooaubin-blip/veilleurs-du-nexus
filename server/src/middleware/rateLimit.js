// Limiteur de débit en mémoire, appliqué aux routes sensibles (connexion/inscription).
// Suffisant pour un MVP mono-instance ; en production, préférer un store partagé.

const buckets = new Map(); // clé -> { count, resetAt }

export function rateLimit({ windowMs = 60_000, max = 20, keyFn } = {}) {
  return (req, res, next) => {
    const key = keyFn ? keyFn(req) : req.ip;
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const retry = Math.ceil((bucket.resetAt - now) / 1000);
      res.set('Retry-After', String(retry));
      return res.status(429).json({ error: `Trop de tentatives. Réessayez dans ${retry} s.`, code: 'RATE_LIMITED' });
    }
    next();
  };
}

// Nettoyage périodique des compteurs expirés.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
}, 60_000).unref?.();
