// État de jeu d'un joueur pendant une partie, et opérations autorisées.
// Toutes les mutations passent par des fonctions pures ici, appelées par le serveur.
// Le client n'émet que des intentions : ces fonctions décident et valident.

import {
  BOARD_COLS,
  PLAYER_ROWS,
  SHOP_SLOTS,
  START_GOLD,
  START_LEVEL,
  START_NEXUS,
  MAX_LEVEL,
  XP_THRESHOLDS,
  BASE_INCOME,
  INTEREST_PER,
  INTEREST_CAP,
  STREAK_GOLD,
  REROLL_COST,
  XP_PRICE,
  XP_PER_BUY,
  COMBINE_COUNT,
} from '../../../shared/src/index.js';
import { UNITS_BY_ID, UNITS, rollCostForLevel, shopOddsForLevel } from '../../../shared/src/index.js';
import { computeActiveSynergies } from '../../../shared/src/index.js';

export const BENCH_SIZE = 9;

let instanceCounter = 0;
export function nextInstanceId() {
  instanceCounter += 1;
  return `u${instanceCounter}`;
}

// Multiplicateur de statistiques selon le nombre d'étoiles (fusion).
export function starMultiplier(star) {
  return Math.pow(1.8, Math.max(0, star - 1));
}

// Coût de vente d'une unité (remboursement).
export function sellValue(unitId, star) {
  const base = UNITS_BY_ID[unitId]?.cost || 1;
  const count = star === 1 ? 1 : star === 2 ? 3 : 9;
  return base * count;
}

export function createPlayerState({ id, name, isBot = false, socketId = null }) {
  return {
    id,
    name,
    isBot,
    socketId,
    nexus: START_NEXUS,
    gold: START_GOLD,
    level: START_LEVEL,
    xp: 0,
    alive: true,
    ready: false,
    bench: new Array(BENCH_SIZE).fill(null),
    board: [], // { instanceId, unitId, star, row, col }
    shop: new Array(SHOP_SLOTS).fill(null),
    shopLocked: false,
    streak: 0, // positif = victoires consécutives, négatif = défaites consécutives
    lastWon: false,
    disconnected: false,
  };
}

// Bonus d'or lié à la série en cours (index = valeur absolue de la série).
export function streakGold(streak) {
  const idx = Math.min(STREAK_GOLD.length - 1, Math.abs(streak));
  return STREAK_GOLD[idx] || 0;
}

export function maxUnits(state) {
  return state.level;
}

export function xpToNext(state) {
  return XP_THRESHOLDS[state.level] || 0;
}

// Ajoute de l'expérience et gère les montées de niveau.
export function addXp(state, amount) {
  state.xp += amount;
  while (state.level < MAX_LEVEL && state.xp >= (XP_THRESHOLDS[state.level] || Infinity)) {
    state.xp -= XP_THRESHOLDS[state.level];
    state.level += 1;
  }
  if (state.level >= MAX_LEVEL) state.xp = 0;
}

// Revenus de début de manche : base + intérêts + bonus de série (victoires/défaites).
export function applyRoundIncome(state) {
  const interest = Math.min(INTEREST_CAP, Math.floor(state.gold / INTEREST_PER));
  const streakBonus = streakGold(state.streak);
  state.gold += BASE_INCOME + interest + streakBonus;
  return { interest, streakBonus };
}

// Aperçu des revenus de la prochaine manche (affiché dans le HUD).
export function incomePreview(state) {
  const interest = Math.min(INTEREST_CAP, Math.floor(state.gold / INTEREST_PER));
  const streakBonus = streakGold(state.streak);
  return { base: BASE_INCOME, interest, streakBonus, total: BASE_INCOME + interest + streakBonus };
}

// Tire une boutique complète selon le niveau du joueur.
export function rollShop(state, rng) {
  const next = [];
  for (let i = 0; i < SHOP_SLOTS; i += 1) {
    const cost = rollCostForLevel(state.level, rng);
    const pool = UNITS.filter((u) => u.cost === cost);
    const pick = pool[Math.floor(rng() * pool.length)] || UNITS[0];
    next.push(pick.id);
  }
  state.shop = next;
  return next;
}

function allInstances(state) {
  const list = [];
  state.bench.forEach((b, i) => b && list.push({ ...b, where: 'bench', index: i }));
  state.board.forEach((b) => list.push({ ...b, where: 'board' }));
  return list;
}

// Applique les fusions en cascade (3 exemplaires identiques -> +1 étoile).
// Conserve en priorité une position de plateau pour l'unité améliorée.
export function resolveCombines(state) {
  let changed = true;
  const upgrades = [];
  while (changed) {
    changed = false;
    const groups = new Map();
    for (const inst of allInstances(state)) {
      const key = `${inst.unitId}#${inst.star}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(inst);
    }
    for (const [key, list] of groups) {
      if (list.length < COMBINE_COUNT) continue;
      const [unitId, starStr] = key.split('#');
      const star = Number(starStr);
      if (star >= 3) continue; // 3 étoiles = maximum
      // Choisit 3 exemplaires : on garde en priorité un exemplaire placé sur le plateau.
      const onBoard = list.filter((i) => i.where === 'board');
      const chosen = [];
      const pool = [...list];
      // Priorité : un exemplaire sur le plateau, puis le reste.
      if (onBoard.length) {
        const chosenBoard = onBoard[0];
        chosen.push(chosenBoard);
        pool.splice(pool.indexOf(chosenBoard), 1);
      }
      while (chosen.length < COMBINE_COUNT) chosen.push(pool.shift());

      // Retire les exemplaires choisis.
      for (const inst of chosen) {
        if (inst.where === 'bench') state.bench[inst.index] = null;
        else state.board = state.board.filter((b) => b.instanceId !== inst.instanceId);
      }
      // Crée l'unité améliorée à l'emplacement du premier exemplaire de plateau, sinon premier slot libre.
      const upgraded = { instanceId: nextInstanceId(), unitId, star: star + 1 };
      const boardAnchor = chosen.find((c) => c.where === 'board');
      if (boardAnchor) {
        state.board.push({ ...upgraded, row: boardAnchor.row, col: boardAnchor.col });
      } else {
        const free = state.bench.findIndex((s) => s === null);
        state.bench[free === -1 ? 0 : free] = upgraded;
      }
      upgrades.push({ unitId, star: star + 1 });
      changed = true;
      break;
    }
  }
  return upgrades;
}

// Achète l'unité d'un emplacement de boutique depuis la réserve.
export function buyUnit(state, slot) {
  const unitId = state.shop[slot];
  if (!unitId) return { ok: false, error: 'Emplacement de boutique vide.' };
  const unit = UNITS_BY_ID[unitId];
  if (!unit) return { ok: false, error: 'Unité inconnue.' };
  if (state.gold < unit.cost) return { ok: false, error: 'Or insuffisant.' };
  const freeSlot = state.bench.findIndex((s) => s === null);
  if (freeSlot === -1) return { ok: false, error: 'Réserve pleine.' };

  state.gold -= unit.cost;
  state.bench[freeSlot] = { instanceId: nextInstanceId(), unitId, star: 1 };
  state.shop[slot] = null;
  const upgrades = resolveCombines(state);
  return { ok: true, upgrades, benchSlot: freeSlot };
}

export function rerollShop(state, rng) {
  if (state.gold < REROLL_COST) return { ok: false, error: 'Or insuffisant pour relancer.' };
  state.gold -= REROLL_COST;
  rollShop(state, rng);
  return { ok: true };
}

// Verrouille (ou déverrouille) la boutique : la sélection est conservée entre les manches.
export function lockShop(state, locked) {
  state.shopLocked = Boolean(locked);
  return { ok: true, locked: state.shopLocked };
}

export function buyXp(state) {
  if (state.level >= MAX_LEVEL) return { ok: false, error: 'Niveau maximum atteint.' };
  if (state.gold < XP_PRICE) return { ok: false, error: 'Or insuffisant.' };
  state.gold -= XP_PRICE;
  addXp(state, XP_PER_BUY);
  return { ok: true };
}

function inPlayerZone(row, col) {
  return PLAYER_ROWS.includes(row) && col >= 0 && col < BOARD_COLS;
}

function findInstance(state, instanceId) {
  const benchIndex = state.bench.findIndex((b) => b && b.instanceId === instanceId);
  if (benchIndex !== -1) return { where: 'bench', index: benchIndex, unit: state.bench[benchIndex] };
  const boardUnit = state.board.find((b) => b.instanceId === instanceId);
  if (boardUnit) return { where: 'board', unit: boardUnit };
  return null;
}

// Place une unité de la réserve sur le plateau du joueur.
export function placeUnit(state, instanceId, row, col) {
  const found = findInstance(state, instanceId);
  if (!found) return { ok: false, error: 'Unité introuvable.' };
  if (!inPlayerZone(row, col)) return { ok: false, error: 'Case hors de votre zone de déploiement.' };
  if (found.where === 'board') return { ok: false, error: 'Unité déjà sur le plateau.' };
  if (state.board.length >= maxUnits(state)) {
    return { ok: false, error: `Nombre maximum d'unités atteint (niveau ${state.level}).` };
  }
  if (state.board.some((b) => b.row === row && b.col === col)) {
    return { ok: false, error: 'Case déjà occupée.' };
  }
  state.bench[found.index] = null;
  state.board.push({ instanceId, unitId: found.unit.unitId, star: found.unit.star, row, col });
  return { ok: true };
}

// Déplace une unité déjà placée.
export function moveUnit(state, instanceId, row, col) {
  const unit = state.board.find((b) => b.instanceId === instanceId);
  if (!unit) return { ok: false, error: 'Unité non placée sur le plateau.' };
  if (!inPlayerZone(row, col)) return { ok: false, error: 'Case hors de votre zone.' };
  if (state.board.some((b) => b !== unit && b.row === row && b.col === col)) {
    return { ok: false, error: 'Case déjà occupée.' };
  }
  unit.row = row;
  unit.col = col;
  return { ok: true };
}

// Renvoie une unité du plateau vers la réserve.
export function toBench(state, instanceId) {
  const unit = state.board.find((b) => b.instanceId === instanceId);
  if (!unit) return { ok: false, error: 'Unité non placée.' };
  const freeSlot = state.bench.findIndex((s) => s === null);
  if (freeSlot === -1) return { ok: false, error: 'Réserve pleine.' };
  state.board = state.board.filter((b) => b.instanceId !== instanceId);
  state.bench[freeSlot] = { instanceId, unitId: unit.unitId, star: unit.star };
  return { ok: true };
}

// Vend une unité (réserve ou plateau) et rembourse une partie de son coût.
export function sellUnit(state, instanceId) {
  const found = findInstance(state, instanceId);
  if (!found) return { ok: false, error: 'Unité introuvable.' };
  const refund = sellValue(found.unit.unitId, found.unit.star);
  state.gold += refund;
  if (found.where === 'bench') state.bench[found.index] = null;
  else state.board = state.board.filter((b) => b.instanceId !== instanceId);
  return { ok: true, refund };
}

// Liste compacte des unités du joueur (plateau + réserve) pour le calcul des synergies.
export function playerUnits(state) {
  return [
    ...state.board.map((b) => UNITS_BY_ID[b.unitId]),
    ...state.bench.filter(Boolean).map((b) => UNITS_BY_ID[b.unitId]),
  ].filter(Boolean);
}

// Construit l'état privé envoyé au client.
export function privateState(state, { round, phase, players }) {
  return {
    you: {
      id: state.id,
      name: state.name,
      gold: state.gold,
      level: state.level,
      xp: state.xp,
      xpToNext: xpToNext(state),
      nexus: state.nexus,
      round,
      phase,
      maxUnits: maxUnits(state),
      streak: state.streak,
      shopLocked: state.shopLocked,
      income: incomePreview(state),
    },
    shop: [...state.shop],
    bench: state.bench.map((b) => (b ? { instanceId: b.instanceId, unitId: b.unitId, star: b.star } : null)),
    board: state.board.map((b) => ({ instanceId: b.instanceId, unitId: b.unitId, star: b.star, row: b.row, col: b.col })),
    synergies: computeActiveSynergies(playerUnits(state)),
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      nexus: p.nexus,
      alive: p.alive,
      isBot: p.isBot,
      level: p.level,
    })),
    shopOdds: shopOddsForLevel(state.level),
  };
}
