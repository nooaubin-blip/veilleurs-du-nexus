// Catalogue des combattants originaux du jeu « Les Veilleurs du Nexus ».
// Aucune donnée n'est reprise d'un jeu existant : noms, statistiques et capacités
// ont été créés pour ce projet. Les valeurs sont volontairement simples à équilibrer.
//
// Champs :
//   id          identifiant stable (utilisé par le serveur et le client)
//   name        nom affiché
//   title       épithète affichée sous le nom
//   cost        coût en or (1 à 5) ; plus le coût est élevé, plus l'unité est rare
//   faction     faction d'origine (voir synergies.js)
//   role        rôle de combat (voir synergies.js)
//   color       couleur du modèle low-poly (hex) utilisée par le rendu 3D
//   stats       { hp, ad, range, attackSpeed, armor }
//   ability     { name, description, cooldown, type, value, ratio }

export const UNITS = [
  {
    id: 'rempart',
    name: 'Rempart',
    title: 'le Mur de Basalte',
    cost: 1,
    faction: 'Bastion',
    role: 'Gardien',
    color: '#6f7d8c',
    stats: { hp: 650, ad: 40, range: 1, attackSpeed: 0.6, armor: 12 },
    ability: {
      name: 'Écu de pierre',
      description: "Se couvre d'un bouclier absorbant les prochains dégâts reçus.",
      cooldown: 6,
      type: 'shield',
      value: 220,
      ratio: 0,
    },
  },
  {
    id: 'sentinelle',
    name: 'Sentinelle',
    title: 'la Vigie des Créneaux',
    cost: 2,
    faction: 'Bastion',
    role: 'Éclaireur',
    color: '#8ea2b3',
    stats: { hp: 520, ad: 55, range: 3, attackSpeed: 0.85, armor: 8 },
    ability: {
      name: 'Tir de guet',
      description: "Une salve précise qui frappe l'ennemi le plus éloigné.",
      cooldown: 5,
      type: 'damage',
      value: 120,
      ratio: 1.2,
    },
  },
  {
    id: 'egide',
    name: 'Égide',
    title: 'le Serment Vivant',
    cost: 4,
    faction: 'Bastion',
    role: 'Médiateur',
    color: '#a6b8c9',
    stats: { hp: 720, ad: 60, range: 2, attackSpeed: 0.7, armor: 14 },
    ability: {
      name: 'Pacte de rempart',
      description: "Bouclier appliqué à l'allié le plus proche et à lui-même.",
      cooldown: 7,
      type: 'shield',
      value: 260,
      ratio: 0,
    },
  },
  {
    id: 'ronce',
    name: 'Ronce',
    title: 'la Racine Farouche',
    cost: 1,
    faction: 'Sylve',
    role: 'Gardien',
    color: '#3f6b4d',
    stats: { hp: 620, ad: 45, range: 1, attackSpeed: 0.62, armor: 10 },
    ability: {
      name: 'Sève tenace',
      description: 'Récupère un peu de vie et réduit les dégâts subis un court instant.',
      cooldown: 6,
      type: 'heal',
      value: 160,
      ratio: 0,
    },
  },
  {
    id: 'feuillage',
    name: 'Feuillage',
    title: 'le Souffle Vert',
    cost: 2,
    faction: 'Sylve',
    role: 'Duelliste',
    color: '#4f8a5b',
    stats: { hp: 560, ad: 70, range: 1, attackSpeed: 0.95, armor: 6 },
    ability: {
      name: 'Déluge de lianes',
      description: "Enchaîne des frappes rapides sur la cible la plus proche.",
      cooldown: 5,
      type: 'damage',
      value: 90,
      ratio: 1.6,
    },
  },
  {
    id: 'chantelune',
    name: 'Chantelune',
    title: 'la Voix des Clairières',
    cost: 3,
    faction: 'Sylve',
    role: 'Arcaniste',
    color: '#7fbf7a',
    stats: { hp: 500, ad: 50, range: 3, attackSpeed: 0.7, armor: 5 },
    ability: {
      name: 'Refrain de sève',
      description: 'Soigne tous les alliés proches de la cible pendant un court instant.',
      cooldown: 6,
      type: 'heal',
      value: 180,
      ratio: 0.6,
    },
  },
  {
    id: 'braise',
    name: 'Braise',
    title: 'l’Étincelle Furieuse',
    cost: 1,
    faction: 'Cendre',
    role: 'Duelliste',
    color: '#b8562f',
    stats: { hp: 540, ad: 75, range: 1, attackSpeed: 1.0, armor: 4 },
    ability: {
      name: 'Trait incendiaire',
      description: 'Frappe la cible avec un jet de flammes brûlant.',
      cooldown: 5,
      type: 'damage',
      value: 110,
      ratio: 1.4,
    },
  },
  {
    id: 'fournaise',
    name: 'Fournaise',
    title: 'le Cœur du Brasier',
    cost: 4,
    faction: 'Cendre',
    role: 'Arcaniste',
    color: '#d8622b',
    stats: { hp: 560, ad: 60, range: 3, attackSpeed: 0.65, armor: 6 },
    ability: {
      name: 'Déflagration',
      description: "Explosion qui touche durement la cible et l'étourdit brièvement.",
      cooldown: 7,
      type: 'damage',
      value: 260,
      ratio: 1.8,
    },
  },
  {
    id: 'etincelle',
    name: 'Étincelle',
    title: 'l’Éclair Vif',
    cost: 2,
    faction: 'Flux',
    role: 'Arcaniste',
    color: '#3f8fbf',
    stats: { hp: 480, ad: 50, range: 3, attackSpeed: 0.8, armor: 4 },
    ability: {
      name: 'Arc voltaïque',
      description: "Frappe la cible d'un éclair et gagne de la vitesse d'attaque.",
      cooldown: 5,
      type: 'damage',
      value: 100,
      ratio: 1.3,
    },
  },
  {
    id: 'deferlante',
    name: 'Déferlante',
    title: 'la Vague Montante',
    cost: 3,
    faction: 'Flux',
    role: 'Duelliste',
    color: '#2f6fa8',
    stats: { hp: 600, ad: 80, range: 1, attackSpeed: 0.9, armor: 7 },
    ability: {
      name: 'Ressac',
      description: "Augmente fortement sa puissance d'attaque pendant quelques secondes.",
      cooldown: 6,
      type: 'buff_ad',
      value: 40,
      ratio: 0,
    },
  },
  {
    id: 'penombre',
    name: 'Pénombre',
    title: 'le Pas Silencieux',
    cost: 2,
    faction: 'Crépuscule',
    role: 'Éclaireur',
    color: '#5b4b8a',
    stats: { hp: 500, ad: 65, range: 2, attackSpeed: 0.9, armor: 5 },
    ability: {
      name: 'Frappe furtive',
      description: "Attaque la cible la plus faible et accélère ses propres attaques.",
      cooldown: 5,
      type: 'damage',
      value: 115,
      ratio: 1.5,
    },
  },
  {
    id: 'voile',
    name: 'Voile',
    title: 'la Main Secourable',
    cost: 3,
    faction: 'Crépuscule',
    role: 'Médiateur',
    color: '#7a6bb0',
    stats: { hp: 580, ad: 50, range: 3, attackSpeed: 0.65, armor: 6 },
    ability: {
      name: 'Étreinte d’ombre',
      description: "Soigne l'allié le plus blessé et le protège d'un bouclier.",
      cooldown: 6,
      type: 'heal',
      value: 200,
      ratio: 0.5,
    },
  },
  {
    id: 'lame-aube',
    name: "Lame d'Aube",
    title: 'la Dernière Aube',
    cost: 5,
    faction: 'Crépuscule',
    role: 'Duelliste',
    color: '#c9a24b',
    stats: { hp: 760, ad: 105, range: 1, attackSpeed: 1.05, armor: 9 },
    ability: {
      name: 'Brise-nuit',
      description: "Une frappe dévastatrice qui exécute les ennemis affaiblis.",
      cooldown: 6,
      type: 'damage',
      value: 300,
      ratio: 2.0,
    },
  },
  {
    id: 'colosse',
    name: 'Colosse',
    title: 'le Veilleur Éternel',
    cost: 5,
    faction: 'Bastion',
    role: 'Gardien',
    color: '#8896a6',
    stats: { hp: 1050, ad: 70, range: 1, attackSpeed: 0.55, armor: 20 },
    ability: {
      name: 'Avalanche',
      description: 'Gagne un énorme bouclier et frappe fort la cible.',
      cooldown: 8,
      type: 'shield',
      value: 420,
      ratio: 0,
    },
  },
  {
    id: 'garde-flux',
    name: 'Garde-Flux',
    title: 'le Barrage Conducteur',
    cost: 2,
    faction: 'Flux',
    role: 'Gardien',
    color: '#3d7fa6',
    stats: { hp: 640, ad: 42, range: 1, attackSpeed: 0.6, armor: 12 },
    ability: {
      name: 'Champ répulsif',
      description: 'Se couvre d’un bouclier chargé qui absorbe les coups.',
      cooldown: 6,
      type: 'shield',
      value: 200,
      ratio: 0,
    },
  },
  {
    id: 'ruche',
    name: 'Ruche',
    title: 'l’Essaim Bourdonnant',
    cost: 2,
    faction: 'Sylve',
    role: 'Éclaireur',
    color: '#6ba85f',
    stats: { hp: 500, ad: 62, range: 3, attackSpeed: 0.88, armor: 6 },
    ability: {
      name: 'Volée de dards',
      description: 'Projette un essaim qui frappe la cible à distance.',
      cooldown: 5,
      type: 'damage',
      value: 110,
      ratio: 1.3,
    },
  },
  {
    id: 'gardien-seuil',
    name: 'Gardien du Seuil',
    title: 'la Sentinelle d’Ombre',
    cost: 1,
    faction: 'Crépuscule',
    role: 'Gardien',
    color: '#4a4270',
    stats: { hp: 610, ad: 42, range: 1, attackSpeed: 0.6, armor: 11 },
    ability: {
      name: 'Voile réparateur',
      description: 'Puise dans l’ombre pour récupérer des points de vie.',
      cooldown: 6,
      type: 'heal',
      value: 170,
      ratio: 0,
    },
  },
  {
    id: 'source',
    name: 'Source',
    title: 'la Fontaine Sereine',
    cost: 2,
    faction: 'Sylve',
    role: 'Médiateur',
    color: '#5fae7a',
    stats: { hp: 560, ad: 45, range: 2, attackSpeed: 0.68, armor: 8 },
    ability: {
      name: 'Eau vive',
      description: 'Soigne l’allié le plus blessé d’une onde apaisante.',
      cooldown: 6,
      type: 'heal',
      value: 190,
      ratio: 0.5,
    },
  },
  {
    id: 'ecorcheur',
    name: 'Écorcheur',
    title: 'le Croc de Braise',
    cost: 3,
    faction: 'Cendre',
    role: 'Duelliste',
    color: '#a8422a',
    stats: { hp: 580, ad: 82, range: 1, attackSpeed: 0.98, armor: 6 },
    ability: {
      name: 'Entaille vive',
      description: 'Déchire la cible d’un coup de griffe enflammé.',
      cooldown: 5,
      type: 'damage',
      value: 140,
      ratio: 1.5,
    },
  },
  {
    id: 'prelat',
    name: 'Prélat',
    title: 'le Sceau de Basalte',
    cost: 3,
    faction: 'Bastion',
    role: 'Médiateur',
    color: '#9aa9bd',
    stats: { hp: 650, ad: 50, range: 2, attackSpeed: 0.66, armor: 13 },
    ability: {
      name: 'Bénédiction d’écu',
      description: 'Accorde un bouclier à lui-même et à l’allié proche.',
      cooldown: 7,
      type: 'shield',
      value: 230,
      ratio: 0,
    },
  },
  {
    id: 'nuee',
    name: 'Nuée',
    title: 'l’Orage Descendant',
    cost: 4,
    faction: 'Flux',
    role: 'Arcaniste',
    color: '#2f8fd6',
    stats: { hp: 520, ad: 55, range: 3, attackSpeed: 0.75, armor: 5 },
    ability: {
      name: 'Foudre ramifiée',
      description: 'Frappe durement la cible d’un éclair concentré.',
      cooldown: 6,
      type: 'damage',
      value: 210,
      ratio: 1.7,
    },
  },
  {
    id: 'fulgur',
    name: 'Fulgur',
    title: 'le Trait Incandescent',
    cost: 5,
    faction: 'Cendre',
    role: 'Éclaireur',
    color: '#e07a2c',
    stats: { hp: 660, ad: 95, range: 3, attackSpeed: 1.0, armor: 7 },
    ability: {
      name: 'Javelot solaire',
      description: 'Lance un trait brûlant qui dévaste la cible la plus faible.',
      cooldown: 6,
      type: 'damage',
      value: 280,
      ratio: 1.9,
    },
  },
];

// Table d'accès rapide par identifiant.
export const UNITS_BY_ID = Object.fromEntries(UNITS.map((u) => [u.id, u]));

// Coût maximum, utile pour borner la boutique par manche.
export const MAX_UNIT_COST = UNITS.reduce((m, u) => Math.max(m, u.cost), 0);

// Répartition des coûts tirée pour la boutique selon le niveau du joueur.
// Renvoie un objet { cout: probabilité } utilisé par le tirage serveur.
export function shopOddsForLevel(level) {
  const table = {
    1: { 1: 100, 2: 0, 3: 0, 4: 0, 5: 0 },
    2: { 1: 100, 2: 0, 3: 0, 4: 0, 5: 0 },
    3: { 1: 75, 2: 25, 3: 0, 4: 0, 5: 0 },
    4: { 1: 55, 2: 30, 3: 15, 4: 0, 5: 0 },
    5: { 1: 45, 2: 33, 3: 20, 4: 2, 5: 0 },
    6: { 1: 30, 2: 40, 3: 25, 4: 5, 5: 0 },
    7: { 1: 19, 2: 35, 3: 35, 4: 10, 5: 1 },
    8: { 1: 15, 2: 25, 3: 35, 4: 20, 5: 5 },
    9: { 1: 10, 2: 15, 3: 30, 4: 30, 5: 15 },
  };
  return table[level] || table[9];
}

// Tire un coût d'unité selon les probabilités du niveau (le rng est fourni).
export function rollCostForLevel(level, rng) {
  const odds = shopOddsForLevel(level);
  const roll = rng() * 100;
  let acc = 0;
  const costs = Object.keys(odds).map(Number).sort((a, b) => a - b);
  for (const cost of costs) {
    acc += odds[cost];
    if (roll < acc) return cost;
  }
  return 1;
}

// Renvoie toutes les unités d'un coût donné.
export function unitsByCost(cost) {
  return UNITS.filter((u) => u.cost === cost);
}
