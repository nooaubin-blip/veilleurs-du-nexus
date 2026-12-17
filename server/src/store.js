// Couche de stockage.
// Deux implémentations interchangeables :
//   1) PostgreSQL via Prisma (si DATABASE_URL est fourni ET que Prisma est généré) ;
//   2) stockage en mémoire (par défaut, pour lancer le MVP sans base de données).
// Le reste du serveur ne connaît que l'interface exposée par `store`.

import crypto from 'node:crypto';
import { config } from './config.js';
import { logger } from './utils/logger.js';

// --- Cosmétiques disponibles (visuels uniquement, aucun avantage compétitif) ---
export const COSMETICS = [
  { code: 'avatar-veilleur', name: 'Veilleur', kind: 'avatar', unitId: null },
  { code: 'avatar-arcaniste', name: 'Arcaniste', kind: 'avatar', unitId: null },
  { code: 'avatar-eclaireur', name: 'Éclaireur', kind: 'avatar', unitId: null },
  { code: 'avatar-gardien', name: 'Gardien', kind: 'avatar', unitId: null },
  { code: 'avatar-mediateur', name: 'Médiateur', kind: 'avatar', unitId: null },
  { code: 'skin-rempart-aurum', name: 'Rempart aurifère', kind: 'skin', unitId: 'rempart' },
  { code: 'skin-braise-azur', name: 'Braise azur', kind: 'skin', unitId: 'braise' },
  { code: 'skin-colosse-obsidienne', name: 'Colosse obsidienne', kind: 'skin', unitId: 'colosse' },
  { code: 'skin-lame-aube-aurore', name: "Lame d'Aube aurore", kind: 'skin', unitId: 'lame-aube' },
];

const DEFAULT_OWNED = ['avatar-veilleur'];

// --- Niveau de compte à partir de l'expérience cumulée ---
export function accountLevelFromXp(xp) {
  // Palier n : 100 * (n-1)^1.4, cumulés.
  let level = 1;
  let remaining = xp;
  while (level < 100) {
    const need = Math.round(100 * Math.pow(level, 1.4));
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }
  const nextNeed = Math.round(100 * Math.pow(level, 1.4));
  return { level, xpInLevel: remaining, xpToNext: nextNeed };
}

// =====================================================================
//  Implémentation en mémoire
// =====================================================================
function makeMemoryStore() {
  const users = new Map(); // id -> {id, username, email, passwordHash}
  const byEmail = new Map(); // email -> id
  const profiles = new Map(); // userId -> profile
  const owned = new Map(); // userId -> Map(code -> {code, equippedUnitId})
  const matches = []; // {id, winnerId, rounds, createdAt, participants}

  function profileOf(userId) {
    if (!profiles.has(userId)) {
      profiles.set(userId, {
        userId,
        level: 1,
        xp: 0,
        avatar: 'avatar-veilleur',
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
      });
    }
    return profiles.get(userId);
  }

  return {
    kind: 'memory',
    async createUser({ username, email, passwordHash }) {
      const id = crypto.randomUUID();
      const user = { id, username, email, passwordHash };
      users.set(id, user);
      byEmail.set(email.toLowerCase(), id);
      profileOf(id);
      for (const code of DEFAULT_OWNED) {
        if (!owned.has(id)) owned.set(id, new Map());
        owned.get(id).set(code, { code, equippedUnitId: null });
      }
      return { id, username, email };
    },
    async findUserByEmail(email) {
      const id = byEmail.get(String(email || '').toLowerCase());
      return id ? users.get(id) : null;
    },
    async findUserById(id) {
      return users.get(id) || null;
    },
    async getProfile(userId) {
      return { ...profileOf(userId) };
    },
    async updateProfile(userId, patch) {
      Object.assign(profileOf(userId), patch);
      return { ...profileOf(userId) };
    },
    async listCosmetics() {
      return COSMETICS;
    },
    async getOwnedCosmetics(userId) {
      const list = owned.get(userId) || new Map();
      return [...list.values()].map((o) => {
        const meta = COSMETICS.find((c) => c.code === o.code) || { name: o.code, kind: 'avatar', unitId: null };
        return { code: o.code, name: meta.name, kind: meta.kind, unitId: meta.unitId, equippedUnitId: o.equippedUnitId };
      });
    },
    async grantCosmetic(userId, code, equippedUnitId = null) {
      if (!owned.has(userId)) owned.set(userId, new Map());
      owned.get(userId).set(code, { code, equippedUnitId });
    },
    async equipAvatar(userId, code) {
      Object.assign(profileOf(userId), { avatar: code });
      await this.grantCosmetic(userId, code);
    },
    async equipSkin(userId, code, unitId) {
      if (!owned.has(userId)) owned.set(userId, new Map());
      owned.get(userId).set(code, { code, equippedUnitId: unitId });
    },
    async recordMatch({ winnerId, rounds, participants }) {
      const id = crypto.randomUUID();
      matches.push({ id, winnerId, rounds, createdAt: new Date().toISOString(), participants });
      for (const p of participants) {
        const prof = profileOf(p.userId);
        prof.gamesPlayed += 1;
        if (p.won) {
          prof.wins += 1;
          prof.xp += 120 + rounds * 10;
        } else {
          prof.losses += 1;
          prof.xp += 40 + p.placement * -1 + 40;
        }
        const lv = accountLevelFromXp(prof.xp);
        prof.level = lv.level;
        // Débloque aléatoirement un cosmétique de temps à autre.
        if (p.won && rounds >= 6 && Math.random() < 0.5) {
          const pool = COSMETICS.filter((c) => !(owned.get(p.userId)?.has(c.code)));
          if (pool.length) {
            const pick = pool[Math.floor(Math.random() * pool.length)];
            await this.grantCosmetic(p.userId, pick.code);
          }
        }
      }
    },
    async getMatchHistory(userId, limit = 10) {
      return matches
        .filter((m) => m.participants.some((p) => p.userId === userId))
        .slice(-limit)
        .reverse();
    },
  };
}

// =====================================================================
//  Implémentation Prisma / PostgreSQL
// =====================================================================
function makePrismaStore(prisma) {
  return {
    kind: 'prisma',
    async createUser({ username, email, passwordHash }) {
      const user = await prisma.user.create({
        data: {
          username,
          email,
          passwordHash,
          profile: { create: { avatar: 'avatar-veilleur' } },
        },
      });
      for (const code of DEFAULT_OWNED) {
        await prisma.playerCosmetic
          .create({ data: { userId: user.id, cosmeticCode: code } })
          .catch(() => {});
      }
      return { id: user.id, username: user.username, email: user.email };
    },
    async findUserByEmail(email) {
      return prisma.user.findUnique({ where: { email } });
    },
    async findUserById(id) {
      return prisma.user.findUnique({ where: { id } });
    },
    async getProfile(userId) {
      const p = await prisma.playerProfile.findUnique({ where: { userId } });
      return p || { userId, level: 1, xp: 0, avatar: 'avatar-veilleur', gamesPlayed: 0, wins: 0, losses: 0 };
    },
    async updateProfile(userId, patch) {
      return prisma.playerProfile.upsert({
        where: { userId },
        update: patch,
        create: { userId, ...patch },
      });
    },
    async listCosmetics() {
      return prisma.cosmetic.findMany();
    },
    async getOwnedCosmetics(userId) {
      const rows = await prisma.playerCosmetic.findMany({
        where: { userId },
        include: { cosmetic: true },
      });
      return rows.map((r) => ({
        code: r.cosmeticCode,
        name: r.cosmetic?.name || r.cosmeticCode,
        kind: r.cosmetic?.kind || 'avatar',
        unitId: r.cosmetic?.unitId || null,
        equippedUnitId: r.equippedUnitId,
      }));
    },
    async grantCosmetic(userId, code, equippedUnitId = null) {
      await prisma.playerCosmetic.upsert({
        where: { userId_cosmeticCode: { userId, cosmeticCode: code } },
        update: { equippedUnitId },
        create: { userId, cosmeticCode: code, equippedUnitId },
      });
    },
    async equipAvatar(userId, code) {
      await prisma.playerProfile.upsert({
        where: { userId },
        update: { avatar: code },
        create: { userId, avatar: code },
      });
      await this.grantCosmetic(userId, code).catch(() => {});
    },
    async equipSkin(userId, code, unitId) {
      await this.grantCosmetic(userId, code, unitId);
    },
    async recordMatch({ winnerId, rounds, participants, matchId }) {
      const match = await prisma.match.create({
        data: {
          id: matchId,
          rounds,
          winnerId,
          participants: {
            create: participants.map((p) => ({
              userId: p.userId,
              placement: p.placement,
              nexus: p.nexus,
              rounds,
              won: !!p.won,
            })),
          },
        },
      });
      for (const p of participants) {
        const prof = await this.getProfile(p.userId);
        const gainedXp = p.won ? 120 + rounds * 10 : 40 + (participants.length - p.placement) * 10;
        const xp = (prof.xp || 0) + gainedXp;
        await this.updateProfile(p.userId, {
          xp,
          level: accountLevelFromXp(xp).level,
          gamesPlayed: (prof.gamesPlayed || 0) + 1,
          wins: (prof.wins || 0) + (p.won ? 1 : 0),
          losses: (prof.losses || 0) + (p.won ? 0 : 1),
        });
      }
      return match;
    },
    async getMatchHistory(userId, limit = 10) {
      return prisma.matchParticipant.findMany({
        where: { userId },
        include: { match: true },
        orderBy: { match: { createdAt: 'desc' } },
        take: limit,
      });
    },
  };
}

// =====================================================================
//  Façade
// =====================================================================
let impl = makeMemoryStore();

export async function initStore() {
  if (!config.databaseUrl) {
    impl = makeMemoryStore();
    logger.info('Stockage : mémoire (aucune DATABASE_URL fournie).');
    return impl;
  }
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    await prisma.$connect();
    // Sème les cosmétiques de référence (idempotent).
    for (const c of COSMETICS) {
      await prisma.cosmetic.upsert({ where: { code: c.code }, update: { name: c.name, kind: c.kind, unitId: c.unitId }, create: c });
    }
    impl = makePrismaStore(prisma);
    logger.info('Stockage : PostgreSQL (Prisma).');
  } catch (err) {
    logger.warn(`Prisma indisponible (${err.message}). Bascule sur le stockage en mémoire.`);
    impl = makeMemoryStore();
  }
  return impl;
}

// Façade qui délègue toujours à l'implémentation active.
export const store = new Proxy(
  {},
  {
    get(_t, prop) {
      const value = impl[prop];
      return typeof value === 'function' ? value.bind(impl) : value;
    },
  },
);
