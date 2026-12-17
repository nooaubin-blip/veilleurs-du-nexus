// Couche temps réel : authentification du socket, matchmaking et actions de jeu.
// Toutes les actions sont validées côté serveur ; le client ne fait qu'émettre des intentions.

import { Server } from 'socket.io';
import { C2S, S2C, PHASES } from '../../../shared/src/index.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { userFromCookieHeader } from '../middleware/auth.js';
import { Matchmaker } from '../game/matchmaking.js';
import { mulberry32, toSeed } from '../game/rng.js';
import {
  buyUnit,
  rerollShop,
  lockShop,
  buyXp,
  placeUnit,
  moveUnit,
  toBench,
  sellUnit,
  equipItem,
  unequipItem,
  pickDraft,
} from '../game/playerState.js';

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin, credentials: true },
  });

  let matchmaker;

  // Émission ciblée vers un socket.
  const emitToPlayer = (socketId, event, payload) => {
    if (socketId) io.to(socketId).emit(event, payload);
  };

  // Émission à tous les joueurs connectés d'une partie.
  const emitToAll = (matchId, event, payload) => {
    const match = matchmaker?.matches.get(matchId);
    if (!match) return;
    for (const p of match.players) {
      if (p.socketId) io.to(p.socketId).emit(event, payload);
    }
  };

  matchmaker = new Matchmaker({
    emitToPlayer,
    emitToAll,
    onMatchEnd: async (match, standings) => {
      // Persistance résumée du résultat (si un stockage persistant est actif).
      try {
        const { store } = await import('../store.js');
        const participants = match.players
          .filter((p) => !p.isBot)
          .map((p) => {
            const s = standings.find((x) => x.id === p.id);
            return { userId: p.id, placement: s?.placement || match.players.length, nexus: p.nexus, won: s?.placement === 1 };
          });
        if (participants.length) {
          await store.recordMatch({
            matchId: match.id,
            winnerId: standings[0]?.id || null,
            rounds: match.round,
            participants,
          });
        }
      } catch (err) {
        logger.warn(`Enregistrement de partie ignoré : ${err.message}`);
      }
    },
  });

  const socketUser = (socket) => socket.data.user || null;

  const sendError = (socket, code, message) => socket.emit(S2C.ERROR, { code, message });

  // Récupère la partie et le joueur associés au socket.
  const context = (socket) => {
    const user = socketUser(socket);
    if (!user) return { user: null, match: null, player: null };
    const match = matchmaker.matchOfSocket(socket.id);
    const player = match ? match.players.find((p) => p.id === user.id) : null;
    return { user, match, player };
  };

  // Enveloppe d'une action de jeu : vérifie la phase et renvoie l'état à jour.
  const gameAction = (socket, handler) => {
    const { user, match, player } = context(socket);
    if (!user) return sendError(socket, 'AUTH_REQUIRED', 'Vous devez être connecté.');
    if (!match || !player) return sendError(socket, 'NOT_IN_MATCH', "Vous n'êtes pas dans une partie.");
    if (!player.alive) return sendError(socket, 'ELIMINATED', 'Vous avez été éliminé.');
    if (match.phase !== PHASES.RECRUIT) {
      return sendError(socket, 'WRONG_PHASE', 'Action possible uniquement pendant la phase de recrutement.');
    }
    const rng = mulberry32(toSeed(`${match.id}-action-${Date.now()}-${player.id}`));
    const result = handler(match, player, rng) || { ok: true };
    if (!result.ok) return sendError(socket, 'ACTION_INVALIDE', result.error || 'Action refusée.');
    match.sendState(player);
    return result;
  };

  io.on('connection', (socket) => {
    // Authentification via le cookie HttpOnly de session.
    const user = userFromCookieHeader(socket.handshake.headers.cookie);
    if (user) {
      socket.data.user = user;
      // Tentative de reconnexion à une partie en cours.
      const match = matchmaker.reconnect(user.id, socket.id);
      if (match) logger.info(`Reconnexion de ${user.username} à la partie ${match.id}.`);
    }

    socket.on(C2S.QUEUE_JOIN, () => {
      const u = socketUser(socket);
      if (!u) return sendError(socket, 'AUTH_REQUIRED', 'Connectez-vous pour jouer.');
      const res = matchmaker.joinQueue({ userId: u.id, username: u.username, socketId: socket.id });
      if (!res.ok) sendError(socket, 'QUEUE', res.error);
    });

    socket.on(C2S.QUEUE_LEAVE, () => {
      const u = socketUser(socket);
      if (u) matchmaker.leaveQueue(u.id);
    });

    socket.on(C2S.PRACTICE_START, () => {
      const u = socketUser(socket);
      if (!u) return sendError(socket, 'AUTH_REQUIRED', 'Connectez-vous pour jouer.');
      matchmaker.startPractice({ userId: u.id, username: u.username, socketId: socket.id });
    });

    socket.on(C2S.ROOM_READY, () => {
      const { match, player } = context(socket);
      if (match && player) match.markReady(player);
    });

    socket.on(C2S.SHOP_BUY, (payload = {}) => {
      gameAction(socket, (_m, player) => {
        const slot = Number(payload.slot);
        if (!Number.isInteger(slot)) return { ok: false, error: 'Emplacement invalide.' };
        return buyUnit(player, slot);
      });
    });

    socket.on(C2S.SHOP_REROLL, () => {
      gameAction(socket, (_m, player, rng) => rerollShop(player, rng));
    });

    socket.on(C2S.SHOP_LOCK, (payload = {}) => {
      gameAction(socket, (_m, player) => lockShop(player, payload.locked));
    });

    socket.on(C2S.BUY_XP, () => {
      gameAction(socket, (_m, player) => buyXp(player));
    });

    socket.on(C2S.UNIT_PLACE, (payload = {}) => {
      gameAction(socket, (_m, player) => placeUnit(player, payload.instanceId, Number(payload.row), Number(payload.col)));
    });

    socket.on(C2S.UNIT_MOVE, (payload = {}) => {
      gameAction(socket, (_m, player) => moveUnit(player, payload.instanceId, Number(payload.row), Number(payload.col)));
    });

    socket.on(C2S.UNIT_BENCH, (payload = {}) => {
      gameAction(socket, (_m, player) => toBench(player, payload.instanceId));
    });

    socket.on(C2S.UNIT_SELL, (payload = {}) => {
      gameAction(socket, (_m, player) => sellUnit(player, payload.instanceId));
    });

    socket.on(C2S.ITEM_EQUIP, (payload = {}) => {
      gameAction(socket, (_m, player) => equipItem(player, payload.instanceId, payload.itemInstanceId));
    });

    socket.on(C2S.ITEM_UNEQUIP, (payload = {}) => {
      gameAction(socket, (_m, player) => unequipItem(player, payload.instanceId, payload.itemInstanceId));
    });

    socket.on(C2S.DRAFT_PICK, (payload = {}) => {
      gameAction(socket, (_m, player) => {
        const slot = Number(payload.slot);
        if (!Number.isInteger(slot)) return { ok: false, error: 'Choix invalide.' };
        return pickDraft(player, slot);
      });
    });

    socket.on(C2S.COMBAT_READY, () => {
      const { match, player } = context(socket);
      if (match && player) match.markReady(player);
    });

    socket.on('disconnect', () => {
      const u = socketUser(socket);
      if (u) matchmaker.handleDisconnect(socket.id, u.id);
    });
  });

  return { io, matchmaker };
}
