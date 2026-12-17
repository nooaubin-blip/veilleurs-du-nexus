// Catalogue des objets équipables originaux de « Les Veilleurs du Nexus ».
// Un objet se fixe sur un combattant (au maximum ITEM_SLOTS_PER_UNIT) et modifie
// ses statistiques au combat. Aucune donnée n'est reprise d'un jeu existant.
//
// Champs :
//   id          identifiant stable (serveur et client)
//   name        nom affiché
//   description effet lisible par le joueur
//   tier        palier de rareté (1 à 3) — sert au tirage
//   color       couleur d'accent utilisée par l'interface
//   stats       bonus appliqués à l'unité équipée :
//               { hp, ad, armor, asPct, dmgPct, apPct, pierce, regen, shield }
//               (hp/ad/armor/pierce sont plats, les autres en %, shield = bouclier de départ)

export const ITEMS = [
  {
    id: 'eclat-lame',
    name: 'Éclat de Lame',
    description: '+12 puissance d’attaque.',
    tier: 1,
    color: '#d8865a',
    stats: { ad: 12 },
  },
  {
    id: 'coeur-pierre',
    name: 'Cœur de Pierre',
    description: '+120 points de vie.',
    tier: 1,
    color: '#8ea2b3',
    stats: { hp: 120 },
  },
  {
    id: 'plaque-bastion',
    name: 'Plaque de Bastion',
    description: '+12 armure.',
    tier: 1,
    color: '#9fb0cc',
    stats: { armor: 12 },
  },
  {
    id: 'plume-flux',
    name: 'Plume de Flux',
    description: '+20 % de vitesse d’attaque.',
    tier: 1,
    color: '#3f8fbf',
    stats: { asPct: 20 },
  },
  {
    id: 'lame-fournaise',
    name: 'Lame Fournaise',
    description: '+20 puissance d’attaque et +10 % de dégâts infligés.',
    tier: 2,
    color: '#d8622b',
    stats: { ad: 20, dmgPct: 10 },
  },
  {
    id: 'sceptre-arcanique',
    name: 'Sceptre Arcanique',
    description: '+25 % de dégâts de capacité.',
    tier: 2,
    color: '#7a6bb0',
    stats: { apPct: 25 },
  },
  {
    id: 'bouclier-aube',
    name: 'Bouclier d’Aube',
    description: '+250 points de vie et +15 armure.',
    tier: 2,
    color: '#c9a24b',
    stats: { hp: 250, armor: 15 },
  },
  {
    id: 'serre-crepuscule',
    name: 'Serre du Crépuscule',
    description: '+18 puissance d’attaque et +8 pénétration d’armure.',
    tier: 2,
    color: '#5b4b8a',
    stats: { ad: 18, pierce: 8 },
  },
  {
    id: 'coeur-nexus',
    name: 'Cœur du Nexus',
    description: '+400 points de vie, +20 armure et 20 PV de régénération par seconde.',
    tier: 3,
    color: '#36d399',
    stats: { hp: 400, armor: 20, regen: 20 },
  },
  {
    id: 'couronne-etoiles',
    name: 'Couronne d’Étoiles',
    description: '+30 puissance d’attaque et +25 % de vitesse d’attaque.',
    tier: 3,
    color: '#e0b34b',
    stats: { ad: 30, asPct: 25 },
  },
  {
    id: 'orbe-orage',
    name: 'Orbe d’Orage',
    description: '+40 % de dégâts de capacité et +15 % de dégâts infligés.',
    tier: 3,
    color: '#22d3ee',
    stats: { apPct: 40, dmgPct: 15 },
  },
  {
    id: 'sceau-veilleurs',
    name: 'Sceau des Veilleurs',
    description: 'Commence le combat avec 200 points de bouclier et +150 PV.',
    tier: 3,
    color: '#67e8f9',
    stats: { shield: 200, hp: 150 },
  },
];

// Table d'accès rapide par identifiant.
export const ITEMS_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// Palier de rareté maximal, utile pour borner les tirages.
export const MAX_ITEM_TIER = ITEMS.reduce((m, i) => Math.max(m, i.tier), 0);

// Objets d'un palier donné.
export function itemsByTier(tier) {
  return ITEMS.filter((i) => i.tier === tier);
}

// Tire un objet au hasard jusqu'au palier indiqué (le rng est fourni).
export function rollItem(rng, maxTier = 1) {
  const pool = ITEMS.filter((i) => i.tier <= maxTier);
  const list = pool.length ? pool : ITEMS;
  return list[Math.floor(rng() * list.length)];
}
