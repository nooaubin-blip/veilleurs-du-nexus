// Contrat d'événements temps réel (client <-> serveur) via Socket.IO.
// Le serveur est seul décisionnaire : les clients n'envoient que des intentions.

export const PHASES = {
  WAITING: 'waiting', // salon en attente de joueurs
  RECRUIT: 'recruit', // recrutement / préparation
  COMBAT: 'combat', // combat automatique en cours
  RESULT: 'result', // affichage du résultat de la manche
  ENDED: 'ended', // partie terminée
};

// Événements émis par le CLIENT vers le SERVEUR.
export const C2S = {
  QUEUE_JOIN: 'queue:join', // rejoindre le matchmaking
  QUEUE_LEAVE: 'queue:leave', // quitter le matchmaking / annuler
  PRACTICE_START: 'practice:start', // partie solo contre bots
  ROOM_READY: 'room:ready', // le joueur est prêt dans le salon
  SHOP_BUY: 'shop:buy', // acheter l'unité d'un emplacement de boutique
  SHOP_REROLL: 'shop:reroll', // relancer la boutique
  SHOP_LOCK: 'shop:lock', // verrouiller/déverrouiller la boutique entre les manches
  BUY_XP: 'xp:buy', // acheter de l'expérience
  UNIT_PLACE: 'unit:place', // placer une unité de la réserve sur le plateau
  UNIT_MOVE: 'unit:move', // déplacer une unité sur le plateau
  UNIT_BENCH: 'unit:bench', // renvoyer une unité du plateau vers la réserve
  UNIT_SELL: 'unit:sell', // vendre une unité
  ITEM_EQUIP: 'item:equip', // équiper un objet de l'inventaire sur une unité
  ITEM_UNEQUIP: 'item:unequip', // retirer un objet d'une unité
  DRAFT_PICK: 'draft:pick', // choisir une unité au carrousel de draft
  COMBAT_READY: 'combat:ready', // le joueur est prêt pour le combat
};

// Événements émis par le SERVEUR vers le CLIENT.
export const S2C = {
  ERROR: 'srv:error',
  LOBBY_UPDATE: 'lobby:update', // état du salon (joueurs, compte à rebours)
  MATCH_START: 'match:start', // la partie commence
  STATE: 'state:update', // état privé du joueur (or, niveau, xp, boutique, réserve...)
  PHASE: 'phase:update', // changement de phase et de manche
  COMBAT_START: 'combat:start', // données du combat à animer
  COMBAT_END: 'combat:end', // résultat du combat
  NEXUS_UPDATE: 'nexus:update', // points de Nexus de chaque joueur
  PLAYER_ELIMINATED: 'player:eliminated',
  MATCH_END: 'match:end', // classement final
};
