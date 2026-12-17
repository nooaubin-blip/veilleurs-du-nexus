// Service temps réel (Socket.IO).
//
// En développement, VITE_SERVER_URL est vide : on passe `undefined` à io()
// pour se connecter à la même origine (le proxy Vite gère /socket.io).
// En production, io() cible l'URL du serveur déployé.
//
// Le serveur fait autorité : le client n'émet que des INTENTIONS et reçoit l'état.

import { io } from 'socket.io-client';
import { C2S, S2C } from '@shared';

// Réexport pratique des noms d'événements contractuels.
export { C2S, S2C };

let socket = null;

// Crée (ou renvoie) l'instance unique de socket.
export function connectSocket() {
  if (socket) return socket;
  const url = import.meta.env.VITE_SERVER_URL || undefined;
  socket = io(url, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });
  return socket;
}

// Renvoie l'instance courante (peut être null si jamais connectée).
export function getSocket() {
  return socket;
}

// Abonne un écouteur à un événement serveur.
export function on(event, cb) {
  if (!socket) connectSocket();
  socket.on(event, cb);
}

// Retire un écouteur.
export function off(event, cb) {
  if (socket) socket.off(event, cb);
}

// Émet une intention vers le serveur.
export function emit(event, payload) {
  if (!socket) connectSocket();
  socket.emit(event, payload);
}

// Ferme la connexion et réinitialise l'instance.
export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}
