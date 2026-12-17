// Constantes de règles partagées entre le client et le serveur.
// Toute valeur d'équilibrage vit ici pour éviter les divergences client/serveur.

// Dimensions du plateau.
export const BOARD_ROWS = 4;
export const BOARD_COLS = 7;

// Zones du plateau : les 2 rangées du haut pour l'ennemi, les 2 du bas pour le joueur.
export const PLAYER_ROWS = [2, 3];
export const ENEMY_ROWS = [0, 1];

// Partie.
export const MAX_PLAYERS = 8;
export const START_NEXUS = 100;
export const PVP_START_ROUND = 3; // les manches 1..2 sont contre des ennemis neutres

// Progression de partie.
export const START_LEVEL = 2;
export const MAX_LEVEL = 9;
// Expérience nécessaire pour passer au niveau suivant (indexé par niveau courant).
export const XP_THRESHOLDS = [0, 0, 2, 6, 10, 20, 36, 56, 80, 0];

// Économie.
export const START_GOLD = 2;
export const BASE_INCOME = 5;
export const INTEREST_PER = 10; // 1 pièce d'intérêt par tranche de 10 pièces gardées
export const INTEREST_CAP = 5;
export const WIN_BONUS = 1;
// Série (streak) : or supplémentaire versé au début de manche selon la série en cours.
// Index = valeur absolue de la série (victoires consécutives OU défaites consécutives).
export const STREAK_GOLD = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5];
export const REROLL_COST = 2;
export const XP_PRICE = 4;
export const XP_PER_BUY = 4;
export const SHOP_SLOTS = 5;

// Fusion : nombre d'exemplaires identiques requis.
export const COMBINE_COUNT = 3;

// Objets équipables.
export const ITEM_SLOTS_PER_UNIT = 3; // objets portables par un combattant
export const ITEM_DROP_ROUNDS = [1, 2, 3]; // manches garantissant un objet
export const ITEM_DROP_EVERY = 3; // puis un objet toutes les N manches

// Carrousel de draft : manches offrant un choix d'unité gratuit.
export const DRAFT_ROUND_INTERVAL = 6; // manche 1, puis toutes les N manches
export const DRAFT_OPTIONS = 5; // nombre d'unités proposées au carrousel

// Matchmaking.
export const BOT_FILL_DELAY_MS = 15000; // délai avant de compléter le salon avec des bots
export const ROOM_EXPIRY_MS = 5 * 60 * 1000; // un salon inactif est libéré après ce délai

// Nexus : dégâts infligés au perdant = dégâts de base de la manche + survie.
export const ROUND_BASE_DAMAGE = 2;

// Types de capacités supportés par le moteur de combat.
export const ABILITY_TYPES = ['damage', 'heal', 'shield', 'buff_ad', 'buff_as'];
