// Orchestrateur d'une partie : manches, phases, appariement, résolution des combats,
// gestion des éliminations et du classement final. Le serveur reste seul décisionnaire.

import {
  PHASES,
  S2C,
  MAX_LEVEL,
  PVP_START_ROUND,
  ROUND_BASE_DAMAGE,
  BOARD_COLS,
  UNITS,
  DRAFT_OPTIONS,
  ITEM_SLOTS_PER_UNIT,
} from '../../../shared/src/index.js';
import { toSeed, mulberry32 } from './rng.js';
import {
  createPlayerState,
  applyRoundIncome,
  rollShop,
  addXp,
  xpToNext,
  buyUnit,
  placeUnit,
  maxUnits,
  privateState,
  starMultiplier,
  shouldGrantItem,
  itemTierForRound,
  grantRandomItem,
  isDraftRound,
  grantDraft,
  pickDraft,
  equipItem,
} from './playerState.js';
import { buildFightUnit, simulate, publicUnit } from './combat.js';

export const RECRUIT_MS = 30000; // durée de la phase de recrutement
export const RESULT_MS = 5000; // pause entre les manches
const NEUTRAL_ROUNDS = PVP_START_ROUND - 1;

// Palette des ennemis neutres.
const NEUTRAL_COLORS = ['#8a5a3c', '#7a4a6c', '#4a6c7a', '#6c7a4a'];

function buildNeutralUnit({ id, round, row, col }) {
  const scale = 1 + (round - 1) * 0.35;
  const maxHp = Math.round(320 * scale);
  return {
    id,
    unitId: 'neutre',
    name: 'Éclat errant',
    star: 1,
    color: NEUTRAL_COLORS[round % NEUTRAL_COLORS.length],
    team: 'enemy',
    row,
    col,
    role: 'Gardien',
    faction: 'Cendre',
    maxHp,
    hp: maxHp,
    shield: 0,
    ad: Math.round(45 * scale),
    range: 1,
    attackSpeed: 0.8,
    armor: 6,
    dmgPct: 0,
    asPct: 0,
    pierce: 0,
    apPct: 0,
    regen: 0,
    ability: { name: 'Éclat', description: 'Frappe simple.', cooldown: 6, type: 'damage', value: 60, ratio: 0.6 },
    abilityTimer: 6,
    attackTimer: 0,
    moveTimer: 0,
    alive: true,
  };
}

// Ennemis neutres des premières manches : placés dans la zone ennemie (rangées 0-1).
function buildNeutralTeam(round) {
  const count = Math.min(2 + round, 6);
  const units = [];
  for (let i = 0; i < count; i += 1) {
    const row = i < 3 ? 1 : 0;
    const col = (i % 3) + 2;
    units.push(buildNeutralUnit({ id: `n${i}`, round, row, col: Math.min(col, BOARD_COLS - 1) }));
  }
  return units;
}

// Convertit le plateau d'un joueur en unités de combat côté "ally" (rangées 2-3).
function buildAllyTeam(player) {
  return player.board.map((b) =>
    buildFightUnit({
      instanceId: b.instanceId,
      unitId: b.unitId,
      star: b.star,
      team: 'ally',
      row: b.row,
      col: b.col,
      items: b.items || [],
    }),
  );
}

// Convertit le plateau d'un adversaire en unités de combat côté "enemy",
// en miroir vertical (rangée 2 -> 1, rangée 3 -> 0).
function buildEnemyTeamFromBoard(opponent) {
  return opponent.board.map((b) =>
    buildFightUnit({
      instanceId: `e-${b.instanceId}`,
      unitId: b.unitId,
      star: b.star,
      team: 'enemy',
      row: b.row === 2 ? 1 : 0,
      col: b.col,
      items: b.items || [],
    }),
  );
}

// IA simple des bots : achète quelques unités et les place sur le plateau.
function runBotTurn(bot, rng) {
  const wanted = maxUnits(bot);
  let guard = 40;
  while (bot.board.length < wanted && guard > 0) {
    guard -= 1;
    // Achète un emplacement abordable au hasard.
    const affordable = bot.shop
      .map((unitId, slot) => ({ unitId, slot }))
      .filter((s) => s.unitId && UNITS.find((u) => u.id === s.unitId).cost <= bot.gold);
    if (!affordable.length) break;
    const pick = affordable[Math.floor(rng() * affordable.length)];
    const res = buyUnit(bot, pick.slot);
    if (!res.ok) break;
    // Place les unités de la réserve sur le plateau.
    for (let i = 0; i < bot.bench.length; i += 1) {
      const inst = bot.bench[i];
      if (!inst) continue;
      const placed = tryPlaceBot(bot, inst.instanceId, rng);
      if (placed) break;
    }
  }
}

function tryPlaceBot(bot, instanceId, rng) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const row = 2 + Math.floor(rng() * 2);
    const col = Math.floor(rng() * BOARD_COLS);
    const res = placeUnit(bot, instanceId, row, col);
    if (res.ok) return true;
  }
  return false;
}

// Équipe automatiquement les objets des bots sur leurs unités du plateau.
function autoEquipBot(bot) {
  for (const item of [...bot.items]) {
    const target = bot.board.find((b) => (b.items || []).length < ITEM_SLOTS_PER_UNIT);
    if (!target) break;
    equipItem(bot, target.instanceId, item.instanceId);
  }
}

export class Match {
  constructor({ id, players, emitToPlayer, emitToAll, onEnd }) {
    this.id = id;
    this.players = players; // états de joueur (voir createPlayerState)
    this.round = 0;
    this.phase = PHASES.WAITING;
    this.timers = [];
    this.emitToPlayer = emitToPlayer;
    this.emitToAll = emitToAll;
    this.onEnd = onEnd;
    this.eliminationOrder = [];
    this.finished = false;
    this.lastCombat = null;
  }

  byId(id) {
    return this.players.find((p) => p.id === id);
  }

  alivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  emit(player, event, payload) {
    if (!player || player.isBot || !player.socketId) return;
    this.emitToPlayer(player.socketId, event, payload);
  }

  broadcast(event, payload) {
    this.emitToAll(this.id, event, payload);
  }

  sendState(player) {
    this.emit(player, S2C.STATE, privateState(player, { round: this.round, phase: this.phase, players: this.players }));
  }

  sendAllStates() {
    for (const p of this.players) this.sendState(p);
  }

  nexusSnapshot() {
    return this.players.map((p) => ({ id: p.id, name: p.name, nexus: p.nexus, alive: p.alive, isBot: p.isBot, level: p.level }));
  }

  start() {
    this.phase = PHASES.WAITING;
    this.nextRound();
  }

  schedule(fn, ms) {
    const t = setTimeout(fn, ms);
    this.timers.push(t);
    return t;
  }

  clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  nextRound() {
    if (this.finished) return;
    this.round += 1;
    this.phase = PHASES.RECRUIT;
    const rng = mulberry32(toSeed(`${this.id}-recruit-${this.round}`));

    for (const p of this.alivePlayers()) {
      applyRoundIncome(p);
      if (p.level < MAX_LEVEL) addXp(p, 2); // progression passive
      if (!p.shopLocked) rollShop(p, rng); // une boutique verrouillée est conservée
      p.ready = false;
      p.draft = null; // un carrousel non résolu ne se reporte pas sur la manche suivante
      // Objet équipable offert à certaines manches (palier progressif selon la manche).
      if (shouldGrantItem(this.round)) grantRandomItem(p, rng, itemTierForRound(this.round));
      // Carrousel de draft : choix d'unité gratuit.
      if (isDraftRound(this.round)) {
        grantDraft(p, rng);
        if (p.isBot) pickDraft(p, Math.floor(rng() * DRAFT_OPTIONS));
      }
      if (p.isBot) {
        runBotTurn(p, rng);
        autoEquipBot(p);
      }
    }

    const endsAt = Date.now() + RECRUIT_MS;
    this.broadcast(S2C.PHASE, { phase: PHASES.RECRUIT, round: this.round, endsAt });
    this.sendAllStates();

    this.recruitTimer = this.schedule(() => this.startCombat(), RECRUIT_MS);
  }

  // Un joueur se déclare prêt. Le combat démarre dès que tous les humains le sont.
  markReady(player) {
    if (this.phase !== PHASES.RECRUIT) return;
    player.ready = true;
    const humans = this.alivePlayers().filter((p) => !p.isBot);
    if (humans.length && humans.every((p) => p.ready)) {
      if (this.recruitTimer) clearTimeout(this.recruitTimer);
      this.recruitTimer = null;
      this.startCombat();
    }
  }

  // Construit les appariements de la manche courante.
  buildPairings() {
    const alive = this.alivePlayers();
    const rng = mulberry32(toSeed(`${this.id}-pair-${this.round}`));
    const pairings = [];

    if (this.round <= NEUTRAL_ROUNDS) {
      for (const p of alive) pairings.push({ a: p, b: null, neutral: true });
      return pairings;
    }

    // Appariement aléatoire déterministe ; si nombre impair, le dernier affronte des neutres.
    const shuffled = [...alive].sort(() => rng() - 0.5);
    for (let i = 0; i < shuffled.length; i += 2) {
      if (i + 1 < shuffled.length) {
        pairings.push({ a: shuffled[i], b: shuffled[i + 1], neutral: false });
      } else {
        pairings.push({ a: shuffled[i], b: null, neutral: true });
      }
    }
    return pairings;
  }

  startCombat() {
    if (this.finished || this.phase !== PHASES.RECRUIT) return;
    this.recruitTimer = null;
    this.phase = PHASES.COMBAT;
    const pairings = this.buildPairings();
    const combatData = [];
    let maxDuration = 0;

    for (const pairing of pairings) {
      const { a, b, neutral } = pairing;
      if (!a.alive) continue;
      const allies = buildAllyTeam(a);
      const enemies = neutral ? buildNeutralTeam(this.round) : buildEnemyTeamFromBoard(b);
      const seed = toSeed(`${this.id}-combat-${this.round}-${a.id}`);
      const sim = simulate({ allies, enemies, seed });
      maxDuration = Math.max(maxDuration, sim.duration);

      combatData.push({ player: a, opponent: b, neutral, sim });

      // Envoi privé de la timeline à animer.
      this.emit(a, S2C.COMBAT_START, {
        round: this.round,
        cols: BOARD_COLS,
        rows: 4,
        duration: Math.min(20, Math.max(4, sim.duration)),
        allies: { name: a.name, units: sim.allies },
        enemies: { name: neutral ? 'Éclats errants' : b?.name || 'Adversaire', units: sim.enemies },
        events: sim.events,
      });
    }

    this.lastCombat = combatData;
    const waitMs = Math.min(22000, Math.max(5000, maxDuration * 1000 + 1500));
    const endsAt = Date.now() + waitMs;
    this.broadcast(S2C.PHASE, { phase: PHASES.COMBAT, round: this.round, endsAt });
    this.schedule(() => this.resolveCombat(), waitMs);
  }

  resolveCombat() {
    if (this.finished) return;
    const eliminatedNow = [];

    for (const entry of this.lastCombat) {
      const { player, opponent, neutral, sim } = entry;
      if (!player.alive) continue;

      const playerWon = sim.winner === 'ally';
      const drew = sim.winner === 'draw';
      let damage = 0;
      if (!playerWon && !drew) {
        damage = ROUND_BASE_DAMAGE + sim.enemySurvivorStars;
        player.nexus = Math.max(0, player.nexus - damage);
      }
      // Série : +1 par victoire consécutive, -1 par défaite consécutive, inchangée sur égalité.
      if (playerWon) player.streak = player.streak > 0 ? player.streak + 1 : 1;
      else if (!drew) player.streak = player.streak < 0 ? player.streak - 1 : -1;
      player.lastWon = playerWon;

      if (player.nexus <= 0 && player.alive) {
        player.alive = false;
        this.eliminationOrder.push(player.id);
        eliminatedNow.push(player);
      }

      this.emit(player, S2C.COMBAT_END, {
        round: this.round,
        won: playerWon,
        draw: drew,
        damageToNexus: damage,
        opponentName: neutral ? 'Éclats errants' : opponent?.name || 'Adversaire',
        nexus: Object.fromEntries(this.players.map((p) => [p.id, p.nexus])),
        players: this.nexusSnapshot(),
        eliminated: eliminatedNow.map((p) => p.id),
      });
    }

    this.broadcast(S2C.NEXUS_UPDATE, {
      nexus: Object.fromEntries(this.players.map((p) => [p.id, p.nexus])),
      players: this.nexusSnapshot(),
    });
    for (const p of eliminatedNow) {
      this.broadcast(S2C.PLAYER_ELIMINATED, { playerId: p.id, name: p.name });
    }

    if (this.alivePlayers().length <= 1) {
      this.schedule(() => this.end(), RESULT_MS);
      return;
    }

    this.phase = PHASES.RESULT;
    const endsAt = Date.now() + RESULT_MS;
    this.broadcast(S2C.PHASE, { phase: PHASES.RESULT, round: this.round, endsAt });
    this.schedule(() => this.nextRound(), RESULT_MS);
  }

  end() {
    if (this.finished) return;
    this.finished = true;
    this.clearTimers();
    this.phase = PHASES.ENDED;

    // Classement : 1er = survivant, puis par ordre d'élimination inversé.
    const standings = [];
    const alive = this.alivePlayers();
    let placement = 1;
    for (const p of alive) standings.push({ id: p.id, name: p.name, placement: placement++, nexus: p.nexus });

    for (let i = this.eliminationOrder.length - 1; i >= 0; i -= 1) {
      const p = this.byId(this.eliminationOrder[i]);
      if (p) standings.push({ id: p.id, name: p.name, placement: placement++, nexus: p.nexus });
    }

    for (const p of this.players) {
      const entry = standings.find((s) => s.id === p.id);
      this.emit(p, S2C.MATCH_END, { placement: entry ? entry.placement : this.players.length, standings, round: this.round });
    }

    this.broadcast(S2C.PHASE, { phase: PHASES.ENDED, round: this.round, endsAt: Date.now() });
    if (typeof this.onEnd === 'function') this.onEnd(this, standings);
  }

  // Marque un joueur comme déconnecté (le bot prend le relais via runBotTurn).
  handleDisconnect(playerId) {
    const p = this.byId(playerId);
    if (p) {
      p.disconnected = true;
      p.socketId = null;
    }
  }

  handleReconnect(playerId, socketId) {
    const p = this.byId(playerId);
    if (p) {
      p.disconnected = false;
      p.socketId = socketId;
      this.sendState(p);
      this.emit(p, S2C.PHASE, { phase: this.phase, round: this.round, endsAt: Date.now() + 5000 });
    }
  }
}

export { createPlayerState, starMultiplier, xpToNext, runBotTurn, publicUnit };
