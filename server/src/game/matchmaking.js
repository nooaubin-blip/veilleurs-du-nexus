// Matchmaking : file d'attente, complément par des bots, création des parties.

import { MAX_PLAYERS, S2C } from '../../../shared/src/index.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { createPlayerState } from './playerState.js';
import { Match } from './match.js';

const BOT_NAMES = [
  'Veilleur IA',
  'Éclat Bleu',
  'Sentinelle IA',
  'Ombre Vive',
  'Gardien IA',
  'Flux Ancien',
  'Écho de Cendre',
  'Voix du Nexus',
];

let matchCounter = 0;

export class Matchmaker {
  constructor({ emitToPlayer, emitToAll, onMatchEnd }) {
    this.emitToPlayer = emitToPlayer; // (socketId, event, payload)
    this.emitToAll = emitToAll; // (matchId, event, payload)
    this.onMatchEnd = onMatchEnd; // (match, standings)
    this.queue = []; // [{ userId, username, socketId }]
    this.fillTimer = null;
    this.queueStartedAt = 0;
    this.matches = new Map(); // matchId -> Match
    this.userToMatch = new Map(); // userId -> matchId
    this.socketToMatch = new Map(); // socketId -> matchId
  }

  isQueued(userId) {
    return this.queue.some((q) => q.userId === userId);
  }

  lobbyPayload() {
    const countdownMs = this.fillTimer ? Math.max(0, this.queueStartedAt + config.botFillDelayMs - Date.now()) : null;
    return {
      roomId: null,
      players: this.queue.map((q, i) => ({ id: q.userId, name: q.username, level: 1, ready: true, isBot: false, nexus: 100 })),
      countdownMs,
      queued: this.queue.length,
      maxPlayers: MAX_PLAYERS,
    };
  }

  broadcastLobby() {
    const payload = this.lobbyPayload();
    for (const q of this.queue) this.emitToPlayer(q.socketId, S2C.LOBBY_UPDATE, payload);
  }

  joinQueue({ userId, username, socketId }) {
    if (this.userToMatch.has(userId)) {
      return { ok: false, error: 'Vous êtes déjà en partie.' };
    }
    if (this.isQueued(userId)) {
      // Met à jour le socket associé (reconnexion).
      const entry = this.queue.find((q) => q.userId === userId);
      entry.socketId = socketId;
      this.broadcastLobby();
      return { ok: true };
    }
    this.queue.push({ userId, username, socketId, level: 1 });
    this.broadcastLobby();

    if (this.queue.length >= MAX_PLAYERS) {
      this.startRoomFromQueue();
      return { ok: true };
    }
    if (!this.fillTimer) {
      this.queueStartedAt = Date.now();
      this.fillTimer = setTimeout(() => this.startRoomFromQueue(), config.botFillDelayMs);
      this.broadcastLobby();
    }
    return { ok: true };
  }

  leaveQueue(userId) {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => q.userId !== userId);
    if (this.queue.length !== before) this.broadcastLobby();
    if (!this.queue.length && this.fillTimer) {
      clearTimeout(this.fillTimer);
      this.fillTimer = null;
    }
    return { ok: true };
  }

  startRoomFromQueue() {
    if (this.fillTimer) {
      clearTimeout(this.fillTimer);
      this.fillTimer = null;
    }
    const humans = this.queue.splice(0, this.queue.length);
    if (!humans.length) return null;
    this.broadcastLobby();
    return this.createMatch(humans);
  }

  // Partie solo : un joueur humain contre des bots.
  startPractice({ userId, username, socketId }) {
    this.leaveQueue(userId);
    return this.createMatch([{ userId, username, socketId, level: 1 }]);
  }

  createMatch(humanEntries) {
    matchCounter += 1;
    const matchId = `m${matchCounter}-${Date.now().toString(36)}`;
    const players = [];

    humanEntries.forEach((h, i) => {
      players.push(createPlayerState({ id: h.userId, name: h.username, isBot: false, socketId: h.socketId }));
    });

    // Complète avec des bots jusqu'à MAX_PLAYERS.
    const botsNeeded = Math.max(0, MAX_PLAYERS - players.length);
    for (let i = 0; i < botsNeeded; i += 1) {
      players.push(
        createPlayerState({
          id: `bot-${matchId}-${i}`,
          name: `${BOT_NAMES[i % BOT_NAMES.length]} ${i + 1}`,
          isBot: true,
          socketId: null,
        }),
      );
    }

    const match = new Match({
      id: matchId,
      players,
      emitToPlayer: (socketId, event, payload) => this.emitToPlayer(socketId, event, payload),
      emitToAll: (mId, event, payload) => this.emitToAll(mId, event, payload),
      onEnd: (m, standings) => this.finishMatch(m, standings),
    });

    this.matches.set(matchId, match);
    for (const p of players) {
      if (!p.isBot) {
        this.userToMatch.set(p.id, matchId);
        if (p.socketId) this.socketToMatch.set(p.socketId, matchId);
      }
    }

    // Annonce la partie à chaque joueur humain (avec son propre identifiant), puis démarre.
    const roster = players.map((p) => ({ id: p.id, name: p.name, nexus: p.nexus, isBot: p.isBot, alive: p.alive }));
    for (const p of players) {
      if (!p.isBot) {
        this.emitToPlayer(p.socketId, S2C.MATCH_START, { roomId: matchId, round: 0, youId: p.id, players: roster });
      }
    }
    match.start();
    logger.info(`Partie créée ${matchId} avec ${players.length} participants (${humanEntries.length} humain(s)).`);
    return match;
  }

  matchOfSocket(socketId) {
    const matchId = this.socketToMatch.get(socketId);
    return matchId ? this.matches.get(matchId) : null;
  }

  matchOfUser(userId) {
    const matchId = this.userToMatch.get(userId);
    return matchId ? this.matches.get(matchId) : null;
  }

  finishMatch(match, standings) {
    logger.info(`Partie ${match.id} terminée. Vainqueur : ${standings[0]?.name || 'inconnu'}.`);
    if (typeof this.onMatchEnd === 'function') this.onMatchEnd(match, standings);
    for (const [socketId, mId] of this.socketToMatch) if (mId === match.id) this.socketToMatch.delete(socketId);
    for (const [userId, mId] of this.userToMatch) if (mId === match.id) this.userToMatch.delete(userId);
    this.matches.delete(match.id);
  }

  handleDisconnect(socketId, userId) {
    this.leaveQueue(userId);
    const match = this.matchOfSocket(socketId);
    if (match) {
      this.socketToMatch.delete(socketId);
      match.handleDisconnect(userId);
    }
  }

  reconnect(userId, socketId) {
    const match = this.matchOfUser(userId);
    if (match) {
      this.socketToMatch.set(socketId, match.id);
      match.handleReconnect(userId, socketId);
      return match;
    }
    return null;
  }
}
