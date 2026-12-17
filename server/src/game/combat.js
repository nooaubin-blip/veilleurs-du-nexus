// Moteur de combat automatique, déterministe et exécuté uniquement côté serveur.
// Il produit une liste d'événements horodatés que le client rejoue pour l'animation.
// Le résultat (survivants, dégâts) n'est jamais décidé par le client.

import { BOARD_ROWS, BOARD_COLS } from '../../../shared/src/index.js';
import { UNITS_BY_ID, SYNERGIES, activeThreshold } from '../../../shared/src/index.js';
import { ITEMS_BY_ID } from '../../../shared/src/index.js';
import { mulberry32 } from './rng.js';
import { starMultiplier } from './playerState.js';

const DT = 0.1; // pas de simulation en secondes
const MOVE_INTERVAL = 0.45; // temps entre deux déplacements d'une unité
const MAX_SECONDS = 35; // durée maximale d'un combat

function round2(v) {
  return Math.round(v * 100) / 100;
}

function chebyshev(a, b) {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

// Construit une entité de combat à partir d'une unité du plateau.
// `items` est la liste d'objets équipés ({ instanceId, itemId }) appliqués par-dessus
// les statistiques de base (les bonus plats s'ajoutent, les pourcentages s'accumulent).
export function buildFightUnit({ instanceId, unitId, star, team, row, col, items = [] }) {
  const def = UNITS_BY_ID[unitId];
  const mult = starMultiplier(star);
  let maxHp = Math.round(def.stats.hp * mult);
  let ad = Math.round(def.stats.ad * mult);
  let armor = def.stats.armor;
  let shield = 0;
  let regen = 0;
  let dmgPct = 0;
  let asPct = 0;
  let apPct = 0;
  let pierce = 0;
  for (const entry of items || []) {
    const item = ITEMS_BY_ID[entry?.itemId || entry];
    if (!item) continue;
    const s = item.stats || {};
    if (s.hp) maxHp += s.hp;
    if (s.ad) ad += s.ad;
    if (s.armor) armor += s.armor;
    if (s.shield) shield += s.shield;
    if (s.regen) regen += s.regen;
    if (s.dmgPct) dmgPct += s.dmgPct;
    if (s.asPct) asPct += s.asPct;
    if (s.apPct) apPct += s.apPct;
    if (s.pierce) pierce += s.pierce;
  }
  return {
    id: instanceId,
    unitId,
    name: def.name,
    star,
    color: def.color,
    team,
    row,
    col,
    role: def.role,
    faction: def.faction,
    maxHp,
    hp: maxHp,
    shield,
    ad,
    range: def.stats.range,
    attackSpeed: def.stats.attackSpeed,
    armor,
    // Modificateurs issus des synergies et des objets.
    dmgPct,
    asPct,
    pierce,
    apPct,
    regen,
    ability: def.ability,
    abilityTimer: def.ability.cooldown,
    attackTimer: 0,
    moveTimer: 0,
    alive: true,
  };
}

// Applique les synergies d'une équipe aux entités correspondantes.
export function applySynergies(units) {
  const counts = {};
  for (const u of units) {
    counts[u.faction] = (counts[u.faction] || 0) + 1;
    counts[u.role] = (counts[u.role] || 0) + 1;
  }
  for (const [name, count] of Object.entries(counts)) {
    const syn = SYNERGIES[name];
    if (!syn) continue;
    const threshold = activeThreshold(name, count);
    if (!threshold) continue;
    const { type, value, value2 } = threshold.effect;
    const owners = units.filter((u) => u.faction === name || u.role === name);
    switch (type) {
      case 'armor':
        units.forEach((u) => (u.armor += value));
        break;
      case 'armor_hp':
        units.forEach((u) => {
          u.armor += value;
          u.maxHp += value2;
          u.hp += value2;
        });
        break;
      case 'regen':
        units.forEach((u) => (u.regen += value));
        break;
      case 'dmg_pct':
        units.forEach((u) => (u.dmgPct += value));
        break;
      case 'as_pct':
        units.forEach((u) => (u.asPct += value));
        break;
      case 'pierce':
        units.forEach((u) => (u.pierce += value));
        break;
      case 'hp_owners':
        owners.forEach((u) => {
          u.maxHp += value;
          u.hp += value;
        });
        break;
      case 'ad_owners':
        owners.forEach((u) => (u.ad += value));
        break;
      case 'ap_owners':
        owners.forEach((u) => (u.apPct += value));
        break;
      case 'scout_owners':
        owners.forEach((u) => {
          u.range += 1;
          u.asPct += value;
        });
        break;
      case 'mediator_owners':
        owners.forEach((u) => (u.regen += value));
        break;
      default:
        break;
    }
  }
  return counts;
}

function occupy(map, u, value = u.id) {
  if (value) map.set(`${u.row},${u.col}`, value);
}

function freeCell(map, map2, row, col, selfId) {
  if (row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return false;
  const key = `${row},${col}`;
  const other = map.get(key);
  return (!other || other === selfId) && !map2.has(key);
}

function stepToward(u, target, occupancy) {
  let best = null;
  let bestDist = chebyshev(u, target);
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const row = u.row + dr;
      const col = u.col + dc;
      if (!freeCell(occupancy.all, occupancy.other, row, col, u.id)) continue;
      const d = Math.max(Math.abs(row - target.row), Math.abs(col - target.col));
      if (d < bestDist) {
        bestDist = d;
        best = { row, col };
      }
    }
  }
  if (!best) return null;
  occupancy.all.delete(`${u.row},${u.col}`);
  u.row = best.row;
  u.col = best.col;
  occupy(occupancy.all, u);
  return best;
}

export function findNearestEnemy(u, enemies) {
  let best = null;
  let bestDist = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = chebyshev(u, e);
    if (d < bestDist || (d === bestDist && best && e.hp < best.hp)) {
      bestDist = d;
      best = e;
    }
  }
  return { target: best, dist: bestDist };
}

function applyDamage(target, amount) {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp -= remaining;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
  }
}

function computeHit(src, target, raw) {
  const base = raw * (1 + (src.dmgPct || 0) / 100);
  const armor = Math.max(0, target.armor - (src.pierce || 0));
  return Math.max(1, base - armor);
}

// Simulation principale. Renvoie les événements, les survivants et le vainqueur.
export function simulate({ allies, enemies, seed }) {
  const rng = mulberry32(typeof seed === 'number' ? seed : 1);
  applySynergies(allies);
  applySynergies(enemies);

  const allUnits = [...allies, ...enemies];
  const events = [];
  const occupancy = { all: new Map(), other: new Map() };
  for (const u of allUnits) occupy(occupancy.all, u);

  const aliveOf = (team) => allUnits.filter((u) => u.team === team && u.alive);

  let t = 0;
  while (t < MAX_SECONDS) {
    // Régénération passive (synergies Sylve / Médiateur).
    for (const u of allUnits) {
      if (u.alive && u.regen > 0) {
        u.hp = Math.min(u.maxHp, u.hp + u.regen * DT);
      }
    }

    for (const u of allUnits) {
      if (!u.alive) continue;
      u.abilityTimer -= DT;
      u.attackTimer -= DT;
      u.moveTimer -= DT;

      const foes = allUnits.filter((o) => o.team !== u.team && o.alive);
      if (!foes.length) break;
      const { target, dist } = findNearestEnemy(u, foes);
      if (!target) continue;

      // Capacité : déclenchée dès que son temps de recharge est écoulé.
      if (u.abilityTimer <= 0) {
        castAbility(u, target, allUnits, events, t);
        u.abilityTimer = u.ability.cooldown;
      }

      // Attaque si la cible est à portée.
      if (dist <= u.range && u.attackTimer <= 0) {
        const dmg = computeHit(u, target, u.ad);
        applyDamage(target, dmg);
        events.push({ t: round2(t), type: 'attack', id: u.id, targetId: target.id, dmg: Math.round(dmg) });
        events.push({ t: round2(t), type: 'hit', id: target.id, hp: Math.round(target.hp), shield: Math.round(target.shield) });
        u.attackTimer = 1 / (u.attackSpeed * (1 + (u.asPct || 0) / 100));
        if (!target.alive) {
          events.push({ t: round2(t), type: 'death', id: target.id });
          occupancy.all.delete(`${target.row},${target.col}`);
        }
      } else if (dist > u.range && u.moveTimer <= 0) {
        const moved = stepToward(u, target, occupancy);
        if (moved) events.push({ t: round2(t), type: 'move', id: u.id, row: moved.row, col: moved.col });
        u.moveTimer = MOVE_INTERVAL;
      }
    }

    if (!aliveOf('ally').length || !aliveOf('enemy').length) break;
    t = round2(t + DT);
  }

  const allyLeft = allies.filter((u) => u.alive);
  const enemyLeft = enemies.filter((u) => u.alive);
  let winner = 'draw';
  if (allyLeft.length && !enemyLeft.length) winner = 'ally';
  else if (enemyLeft.length && !allyLeft.length) winner = 'enemy';
  else if (allyLeft.length && enemyLeft.length) {
    // Temps écoulé : compare les PV restants en pourcentage.
    const ratio = (arr) => arr.reduce((s, u) => s + u.hp / u.maxHp, 0) / Math.max(1, arr.length);
    const ra = ratio(allyLeft);
    const re = ratio(enemyLeft);
    winner = ra > re ? 'ally' : re > ra ? 'enemy' : 'draw';
  }

  return {
    events,
    duration: round2(t),
    winner,
    allySurvivors: allyLeft.length,
    enemySurvivors: enemyLeft.length,
    allySurvivorStars: allyLeft.reduce((s, u) => s + u.star, 0),
    enemySurvivorStars: enemyLeft.reduce((s, u) => s + u.star, 0),
    allies: allies.map(publicUnit),
    enemies: enemies.map(publicUnit),
  };
}

function castAbility(u, primaryTarget, allUnits, events, t) {
  const ab = u.ability;
  const enemyList = allUnits.filter((o) => o.alive && o.team !== u.team);
  const friendList = allUnits.filter((o) => o.alive && o.team === u.team);
  switch (ab.type) {
    case 'damage': {
      const target = primaryTarget || enemyList[0];
      if (!target) return;
      const raw = (ab.value + (ab.ratio || 0) * u.ad) * (1 + (u.apPct || 0) / 100);
      const dmg = computeHit(u, target, raw);
      applyDamage(target, dmg);
      events.push({ t: round2(t), type: 'ability', id: u.id, name: ab.name, targetId: target.id });
      events.push({ t: round2(t), type: 'hit', id: target.id, hp: Math.round(target.hp), shield: Math.round(target.shield) });
      if (!target.alive) events.push({ t: round2(t), type: 'death', id: target.id });
      break;
    }
    case 'heal': {
      const hurt = friendList.filter((f) => f.hp < f.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const target = hurt[0];
      if (!target) return;
      const amount = Math.round(ab.value + (ab.ratio || 0) * u.ad);
      target.hp = Math.min(target.maxHp, target.hp + amount);
      events.push({ t: round2(t), type: 'ability', id: u.id, name: ab.name, targetId: target.id });
      events.push({ t: round2(t), type: 'heal', id: target.id, amount });
      break;
    }
    case 'shield': {
      const amount = Math.round(ab.value + (ab.ratio || 0) * u.ad);
      u.shield += amount;
      events.push({ t: round2(t), type: 'ability', id: u.id, name: ab.name, targetId: u.id });
      events.push({ t: round2(t), type: 'hit', id: u.id, hp: Math.round(u.hp), shield: Math.round(u.shield) });
      break;
    }
    case 'buff_ad': {
      u.ad += ab.value;
      events.push({ t: round2(t), type: 'ability', id: u.id, name: ab.name, targetId: u.id });
      break;
    }
    case 'buff_as': {
      u.asPct += ab.value;
      events.push({ t: round2(t), type: 'ability', id: u.id, name: ab.name, targetId: u.id });
      break;
    }
    default:
      break;
  }
}

// Projection publique d'une unité pour l'envoi au client (animation).
export function publicUnit(u) {
  return {
    instanceId: u.id,
    unitId: u.unitId,
    name: u.name,
    star: u.star,
    color: u.color,
    team: u.team,
    row: u.row,
    col: u.col,
    maxHp: u.maxHp,
    hp: Math.round(u.hp),
    ad: u.ad,
    range: u.range,
    attackSpeed: u.attackSpeed,
    armor: u.armor,
  };
}
