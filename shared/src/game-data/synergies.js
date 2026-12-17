// Factions, rôles et bonus de synergie.
// Les seuils et effets sont décidés ici ; le serveur les applique au calcul de combat,
// le client les affiche (surbrillance des synergies actives).

export const FACTIONS = ['Bastion', 'Sylve', 'Cendre', 'Flux', 'Crépuscule'];
export const ROLES = ['Gardien', 'Duelliste', 'Arcaniste', 'Éclaireur', 'Médiateur'];

// Chaque synergie possède des paliers (seuil -> description + effet technique).
// effet : { type, target, value } appliqué par le serveur.
export const SYNERGIES = {
  Bastion: {
    kind: 'faction',
    thresholds: [
      { count: 2, description: '+10 armure à tous les alliés.', effect: { type: 'armor', target: 'team', value: 10 } },
      { count: 4, description: '+25 armure et +150 PV à tous les alliés.', effect: { type: 'armor_hp', target: 'team', value: 25, value2: 150 } },
      { count: 6, description: '+45 armure et +350 PV à tous les alliés.', effect: { type: 'armor_hp', target: 'team', value: 45, value2: 350 } },
    ],
  },
  Sylve: {
    kind: 'faction',
    thresholds: [
      { count: 2, description: 'Les alliés récupèrent 20 PV par seconde.', effect: { type: 'regen', target: 'team', value: 20 } },
      { count: 4, description: 'Les alliés récupèrent 60 PV par seconde.', effect: { type: 'regen', target: 'team', value: 60 } },
      { count: 6, description: 'Les alliés récupèrent 110 PV par seconde.', effect: { type: 'regen', target: 'team', value: 110 } },
    ],
  },
  Cendre: {
    kind: 'faction',
    thresholds: [
      { count: 2, description: '+15 % de dégâts infligés à tous les alliés.', effect: { type: 'dmg_pct', target: 'team', value: 15 } },
      { count: 4, description: '+35 % de dégâts infligés à tous les alliés.', effect: { type: 'dmg_pct', target: 'team', value: 35 } },
      { count: 6, description: '+60 % de dégâts infligés à tous les alliés.', effect: { type: 'dmg_pct', target: 'team', value: 60 } },
    ],
  },
  Flux: {
    kind: 'faction',
    thresholds: [
      { count: 2, description: '+15 % de vitesse d’attaque aux alliés.', effect: { type: 'as_pct', target: 'team', value: 15 } },
      { count: 4, description: '+35 % de vitesse d’attaque aux alliés.', effect: { type: 'as_pct', target: 'team', value: 35 } },
      { count: 6, description: '+60 % de vitesse d’attaque aux alliés.', effect: { type: 'as_pct', target: 'team', value: 60 } },
    ],
  },
  Crépuscule: {
    kind: 'faction',
    thresholds: [
      { count: 2, description: 'Les attaques ignorent 8 armure ennemie.', effect: { type: 'pierce', target: 'team', value: 8 } },
      { count: 4, description: 'Les attaques ignorent 20 armure ennemie.', effect: { type: 'pierce', target: 'team', value: 20 } },
      { count: 6, description: 'Les attaques ignorent 35 armure ennemie.', effect: { type: 'pierce', target: 'team', value: 35 } },
    ],
  },
  Gardien: {
    kind: 'role',
    thresholds: [
      { count: 2, description: 'Les Gardiens gagnent +250 PV.', effect: { type: 'hp_owners', target: 'role', value: 250 } },
      { count: 4, description: 'Les Gardiens gagnent +600 PV.', effect: { type: 'hp_owners', target: 'role', value: 600 } },
      { count: 6, description: 'Les Gardiens gagnent +1200 PV.', effect: { type: 'hp_owners', target: 'role', value: 1200 } },
    ],
  },
  Duelliste: {
    kind: 'role',
    thresholds: [
      { count: 2, description: 'Les Duellistes gagnent +20 puissance d’attaque.', effect: { type: 'ad_owners', target: 'role', value: 20 } },
      { count: 4, description: 'Les Duellistes gagnent +50 puissance d’attaque.', effect: { type: 'ad_owners', target: 'role', value: 50 } },
      { count: 6, description: 'Les Duellistes gagnent +90 puissance d’attaque.', effect: { type: 'ad_owners', target: 'role', value: 90 } },
    ],
  },
  Arcaniste: {
    kind: 'role',
    thresholds: [
      { count: 2, description: 'Les Arcanistes infligent +25 % de dégâts de capacité.', effect: { type: 'ap_owners', target: 'role', value: 25 } },
      { count: 4, description: 'Les Arcanistes infligent +60 % de dégâts de capacité.', effect: { type: 'ap_owners', target: 'role', value: 60 } },
      { count: 6, description: 'Les Arcanistes infligent +110 % de dégâts de capacité.', effect: { type: 'ap_owners', target: 'role', value: 110 } },
    ],
  },
  Éclaireur: {
    kind: 'role',
    thresholds: [
      { count: 2, description: 'Les Éclaireurs gagnent +1 portée et +10 % de vitesse d’attaque.', effect: { type: 'scout_owners', target: 'role', value: 10 } },
      { count: 3, description: 'Les Éclaireurs gagnent +1 portée et +25 % de vitesse d’attaque.', effect: { type: 'scout_owners', target: 'role', value: 25 } },
      { count: 4, description: 'Les Éclaireurs gagnent +1 portée et +45 % de vitesse d’attaque.', effect: { type: 'scout_owners', target: 'role', value: 45 } },
    ],
  },
  Médiateur: {
    kind: 'role',
    thresholds: [
      { count: 2, description: 'Les Médiateurs soignent 30 PV/s dans un rayon proche.', effect: { type: 'mediator_owners', target: 'role', value: 30 } },
      { count: 3, description: 'Les Médiateurs soignent 70 PV/s dans un rayon proche.', effect: { type: 'mediator_owners', target: 'role', value: 70 } },
      { count: 4, description: 'Les Médiateurs soignent 120 PV/s dans un rayon proche.', effect: { type: 'mediator_owners', target: 'role', value: 120 } },
    ],
  },
};

// Calcule le palier actif pour un comptage donné d'une synergie.
export function activeThreshold(synergyName, count) {
  const syn = SYNERGIES[synergyName];
  if (!syn) return null;
  let active = null;
  for (const t of syn.thresholds) {
    if (count >= t.count) active = t;
  }
  return active;
}

// À partir d'une liste d'unités, renvoie les comptages de synergies par nom.
export function countSynergies(units) {
  const counts = {};
  for (const u of units) {
    if (!u) continue;
    counts[u.faction] = (counts[u.faction] || 0) + 1;
    counts[u.role] = (counts[u.role] || 0) + 1;
  }
  return counts;
}

// Renvoie la liste des synergies actives avec leur palier, pour l'affichage client.
export function computeActiveSynergies(units) {
  const counts = countSynergies(units);
  const result = [];
  for (const [name, count] of Object.entries(counts)) {
    const syn = SYNERGIES[name];
    if (!syn) continue;
    const active = activeThreshold(name, count);
    result.push({
      name,
      kind: syn.kind,
      count,
      thresholds: syn.thresholds.map((t) => t.count),
      active: active ? active.description : null,
    });
  }
  // Tri : actives d'abord, puis par comptage décroissant.
  return result.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || b.count - a.count);
}
