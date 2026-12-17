// Modèles 3D des combattants : personnages ARTICULÉS construits par code.
// Chaque personnage possède un « squelette » (hiérarchie de groupes) exposé via
// userData.rig, ce qui permet au moteur (scene.js) de jouer de vraies animations
// (marche, attaque, mort, capacités) sans fichiers externes.
// Le rendu utilise des matériaux PBR (MeshStandardMaterial) éclairés par un
// environnement HDR procédural, pour un aspect « jeu » plutôt que low-poly plat.

import * as THREE from 'three';

const HIP_Y = 0.58; // hauteur du bassin (pieds à y = 0)

// --- Utilitaires matériaux ------------------------------------------------

function pbr(color, opts = {}) {
  const {
    roughness = 0.7,
    metalness = 0.15,
    emissive = null,
    emissiveIntensity = 0,
    flatShading = false,
    opacity = 1,
    transparent = false,
  } = opts;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
    flatShading,
    opacity,
    transparent,
  });
}

// Ajoute un maillage à un parent avec position/rotation optionnelles.
function part(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

// Construit un membre à deux segments (haut + articulation + bas).
// Le pivot du groupe est en haut du membre ; la rotation anime donc
// naturellement l'épaule/la hanche.
function makeLimb(material, { upper = 0.28, lower = 0.28, radius = 0.07, taper = 0.82 } = {}) {
  const root = new THREE.Group();

  const upperLen = Math.max(0.04, upper - radius * 2);
  const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, upperLen, 6, 12), material);
  upperMesh.position.y = -upper / 2;
  upperMesh.castShadow = true;
  root.add(upperMesh);

  const joint = new THREE.Group();
  joint.position.y = -upper;
  root.add(joint);

  const lowerRadius = radius * taper;
  const lowerLen = Math.max(0.04, lower - lowerRadius * 2);
  const lowerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(lowerRadius, lowerLen, 6, 12), material);
  lowerMesh.position.y = -lower / 2;
  lowerMesh.castShadow = true;
  joint.add(lowerMesh);

  return { root, joint, upperMesh, lowerMesh, length: upper + lower };
}

// --- Personnage ------------------------------------------------------------

// Construit un personnage articulé complet pour un rôle et une faction donnés.
// def = { unitId, color, star, role, faction }
function buildHumanoid(def) {
  const baseColor = new THREE.Color(def.color || '#22d3ee');
  const accentColor = baseColor.clone().offsetHSL(0, 0.06, 0.18);
  const darkColor = baseColor.clone().offsetHSL(0, 0.02, -0.24);

  const armorMat = pbr(baseColor, { roughness: 0.42, metalness: 0.58 });
  const clothMat = pbr(darkColor, { roughness: 0.92, metalness: 0.04 });
  const skinMat = pbr(0x2b3040, { roughness: 0.78, metalness: 0.06 });
  const accentMat = pbr(accentColor, {
    roughness: 0.28,
    metalness: 0.45,
    emissive: accentColor,
    emissiveIntensity: 0.55,
  });

  const group = new THREE.Group(); // origine aux pieds
  const root = new THREE.Group(); // pour le « bob » global
  group.add(root);
  const meshes = [];
  const floaty = [];
  const track = (m) => {
    meshes.push(m);
    return m;
  };

  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  root.add(hips);

  const torso = new THREE.Group();
  torso.position.y = 0.16;
  hips.add(torso);

  // Buste et hanches.
  track(part(hips, new THREE.CapsuleGeometry(0.15, 0.1, 6, 14), armorMat, [0, 0.05, 0]));
  track(part(torso, new THREE.CapsuleGeometry(0.163, 0.12, 8, 16), armorMat, [0, 0.08, 0]));

  // Épaulières.
  const shoulderGeo = new THREE.SphereGeometry(0.088, 12, 10);
  track(part(torso, shoulderGeo, accentMat, [0.185, 0.23, 0]));
  track(part(torso, shoulderGeo, accentMat, [-0.185, 0.23, 0]));

  // Tête + casque.
  const head = new THREE.Group();
  head.position.y = 0.34;
  torso.add(head);
  track(part(head, new THREE.SphereGeometry(0.125, 16, 14), skinMat, [0, 0.03, 0]));

  // Membres.
  const armR = makeLimb(armorMat, { upper: 0.22, lower: 0.2, radius: 0.058 });
  armR.root.position.set(0.2, 0.22, 0);
  torso.add(armR.root);
  meshes.push(armR.upperMesh, armR.lowerMesh);

  const armL = makeLimb(armorMat, { upper: 0.22, lower: 0.2, radius: 0.058 });
  armL.root.position.set(-0.2, 0.22, 0);
  torso.add(armL.root);
  meshes.push(armL.upperMesh, armL.lowerMesh);

  const legR = makeLimb(clothMat, { upper: 0.29, lower: 0.29, radius: 0.072 });
  legR.root.position.set(0.093, 0, 0);
  hips.add(legR.root);
  meshes.push(legR.upperMesh, legR.lowerMesh);

  const legL = makeLimb(clothMat, { upper: 0.29, lower: 0.29, radius: 0.072 });
  legL.root.position.set(-0.093, 0, 0);
  hips.add(legL.root);
  meshes.push(legL.upperMesh, legL.lowerMesh);

  const rig = {
    root,
    hips,
    torso,
    chest,
    head,
    armR,
    armL,
    legR,
    legL,
    floaty,
    weapon: null,
    baseHipY: HIP_Y,
  };

  applyRoleGear(def.role, {
    rig,
    group,
    head,
    torso,
    armL,
    armR,
    hips,
    armorMat,
    accentMat,
    clothMat,
    skinMat,
    track,
    floaty,
  });

  applyFactionStyle(def.faction, {
    head,
    torso,
    hips,
    armorMat,
    accentMat,
    clothMat,
    track,
    floaty,
  });

  group.userData = {
    meshes,
    rig,
    floaty,
    bodyMaterial: armorMat,
    accentMaterial: accentMat,
    height: 1.24,
  };
  return group;
}

// Ajoute l'équipement spécifique au rôle et renvoie le modèle.
function applyRoleGear(role, ctx) {
  const { head, torso, armL, armR, hips, armorMat, accentMat, clothMat, track, floaty, rig } = ctx;

  switch (role) {
    case 'Gardien': {
      // Casque à crête + écu + plaques.
      track(part(head, new THREE.ConeGeometry(0.11, 0.24, 8), armorMat, [0, 0.13, 0]));
      track(part(head, new THREE.BoxGeometry(0.03, 0.16, 0.2), accentMat, [0, 0.2, 0]));
      const shield = new THREE.Group();
      shield.position.set(0, -0.16, 0.02);
      track(part(shield, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18), armorMat, [0, 0, 0], [Math.PI / 2, 0, 0]));
      track(part(shield, new THREE.SphereGeometry(0.07, 12, 10), accentMat, [0, 0, 0.05]));
      armL.joint.add(shield);
      rig.weapon = shield;
      break;
    }
    case 'Duelliste': {
      // Lame tenue dans la main droite.
      const blade = new THREE.Group();
      blade.position.set(0, -0.2, 0);
      track(part(blade, new THREE.BoxGeometry(0.045, 0.62, 0.11), accentMat, [0, -0.31, 0]));
      track(part(blade, new THREE.ConeGeometry(0.06, 0.16, 4), accentMat, [0, -0.66, 0], [Math.PI, 0, 0]));
      track(part(blade, new THREE.BoxGeometry(0.16, 0.05, 0.07), armorMat, [0, 0.02, 0]));
      armR.joint.add(blade);
      rig.weapon = blade;
      break;
    }
    case 'Arcaniste': {
      // Robe + cristal flottant + bâton.
      track(part(hips, new THREE.ConeGeometry(0.24, 0.5, 12), clothMat, [0, -0.22, 0]));
      const crystal = track(part(torso, new THREE.OctahedronGeometry(0.13, 0), accentMat, [0.28, 0.18, 0.12]));
      crystal.userData.floaty = true;
      crystal.userData.baseY = 0.18;
      floaty.push(crystal);
      track(part(armR.joint, new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), armorMat, [0, -0.24, 0.02], [0.2, 0, 0]));
      track(part(head, new THREE.TorusGeometry(0.11, 0.018, 8, 20), accentMat, [0, 0.16, 0], [1.2, 0, 0]));
      break;
    }
    case 'Éclaireur': {
      // Cape + arc d'énergie.
      const cape = track(part(torso, new THREE.BoxGeometry(0.34, 0.44, 0.05), clothMat, [0, -0.02, -0.13], [0.22, 0, 0]));
      cape.userData.cape = true;
      track(part(head, new THREE.ConeGeometry(0.13, 0.16, 10), clothMat, [0, 0.12, -0.02]));
      const bow = new THREE.Group();
      bow.position.set(0, -0.2, 0.04);
      track(part(bow, new THREE.TorusGeometry(0.19, 0.015, 8, 18, Math.PI * 1.3), accentMat, [0, 0, 0], [0, 0, 0.2]));
      armL.joint.add(bow);
      rig.weapon = bow;
      break;
    }
    case 'Médiateur':
    default: {
      // Orbe + halo.
      const orb = track(part(torso, new THREE.SphereGeometry(0.1, 16, 14), accentMat, [0.3, 0.16, 0.1]));
      orb.userData.floaty = true;
      orb.userData.baseY = 0.16;
      floaty.push(orb);
      track(part(head, new THREE.TorusGeometry(0.16, 0.02, 8, 24), accentMat, [0, 0.2, 0], [Math.PI / 2, 0, 0]));
      track(part(torso, new THREE.BoxGeometry(0.06, 0.3, 0.1), accentMat, [0, -0.14, 0.19]));
      break;
    }
  }
}

// --- API publique ----------------------------------------------------------

// Ajoute la signature visuelle propre à la faction, par-dessus l'équipement de rôle.
// Objectif : reconnaître une faction d'un coup d'œil sur le plateau.
function applyFactionStyle(faction, ctx) {
  const { head, torso, armorMat, accentMat, clothMat, track, floaty } = ctx;
  switch (faction) {
    case 'Bastion': {
      // Épaulières anguleuses et emblème de poitrine (aspect massif).
      track(part(torso, new THREE.BoxGeometry(0.15, 0.11, 0.17), armorMat, [0.2, 0.24, 0]));
      track(part(torso, new THREE.BoxGeometry(0.15, 0.11, 0.17), armorMat, [-0.2, 0.24, 0]));
      track(part(torso, new THREE.BoxGeometry(0.12, 0.12, 0.04), accentMat, [0, 0.06, 0.17]));
      break;
    }
    case 'Sylve': {
      // Feuillages d'épaule et pousse lumineuse.
      track(part(torso, new THREE.ConeGeometry(0.08, 0.22, 5), clothMat, [0.2, 0.31, -0.03], [0.4, 0, -0.5]));
      track(part(torso, new THREE.ConeGeometry(0.08, 0.22, 5), clothMat, [-0.2, 0.31, -0.03], [0.4, 0, 0.5]));
      const sprout = track(part(head, new THREE.ConeGeometry(0.05, 0.16, 5), accentMat, [0, 0.2, 0]));
      sprout.userData.floaty = true;
      sprout.userData.baseY = 0.2;
      floaty.push(sprout);
      break;
    }
    case 'Cendre': {
      // Cornes et braise flottante.
      track(part(head, new THREE.ConeGeometry(0.035, 0.18, 6), accentMat, [0.08, 0.18, 0], [0, 0, -0.35]));
      track(part(head, new THREE.ConeGeometry(0.035, 0.18, 6), accentMat, [-0.08, 0.18, 0], [0, 0, 0.35]));
      const ember = track(part(torso, new THREE.IcosahedronGeometry(0.05, 0), accentMat, [0.26, 0.05, 0.12]));
      ember.userData.floaty = true;
      ember.userData.baseY = 0.05;
      floaty.push(ember);
      break;
    }
    case 'Flux': {
      // Halo d'énergie au-dessus de la tête et éclat latéral.
      const halo = track(part(head, new THREE.TorusGeometry(0.12, 0.015, 8, 22), accentMat, [0, 0.23, 0], [Math.PI / 2, 0, 0]));
      halo.userData.floaty = true;
      halo.userData.baseY = 0.23;
      floaty.push(halo);
      track(part(torso, new THREE.OctahedronGeometry(0.045, 0), accentMat, [-0.24, 0.12, 0.1]));
      break;
    }
    case 'Crépuscule':
    default: {
      // Capuche tombante et écharpe d'ombre.
      track(part(head, new THREE.ConeGeometry(0.16, 0.26, 8), clothMat, [0, 0.12, -0.02]));
      track(part(torso, new THREE.BoxGeometry(0.3, 0.08, 0.16), clothMat, [0, 0.26, 0.02]));
      track(part(torso, new THREE.OctahedronGeometry(0.05, 0), accentMat, [0.24, 0.12, 0.12]));
      break;
    }
  }
}

// Construit le modèle d'une unité. Conservé compatible avec l'ancien appel.
// def = { unitId, color, star, role, faction }
export function createUnitModel(def = {}) {
  const role = def.role || 'Duelliste';
  const star = def.star || 1;
  const group = buildHumanoid({ ...def, role });

  // Croissance selon les étoiles (fusion).
  const scale = 0.86 + 0.11 * (star - 1);
  group.scale.setScalar(scale);
  group.userData.starScale = scale;

  // Légère variation de teinte selon l'identifiant pour éviter l'uniformité.
  return group;
}

// Anneau d'équipe au sol, additif et lumineux.
export function createTeamRing(team) {
  const color = team === 'enemy' ? 0xff4d4d : 0x35e0ff;
  const geo = new THREE.RingGeometry(0.36, 0.5, 40);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;

  const glowGeo = new THREE.RingGeometry(0.2, 0.52, 40);
  const glowMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.015;

  const group = new THREE.Group();
  group.add(glow, ring);
  group.userData.dispose = () => {
    geo.dispose();
    glowGeo.dispose();
    mat.dispose();
    glowMat.dispose();
  };
  return group;
}

// Barre de vie (fond sombre + remplissage coloré), facturée « face caméra ».
export function createHealthBar({ width = 0.78, height = 0.095 } = {}) {
  const group = new THREE.Group();
  const bgGeo = new THREE.PlaneGeometry(width + 0.03, height + 0.03);
  const fgGeo = new THREE.PlaneGeometry(width, height);
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x05070d,
    transparent: true,
    opacity: 0.82,
    depthTest: false,
  });
  const fgMat = new THREE.MeshBasicMaterial({ color: 0x36d399, depthTest: false });
  const bg = new THREE.Mesh(bgGeo, bgMat);
  const fg = new THREE.Mesh(fgGeo, fgMat);
  fg.position.z = 0.002;
  bg.renderOrder = 20;
  fg.renderOrder = 21;
  group.add(bg, fg);
  group.userData = {
    width,
    fg,
    dispose: () => {
      bgGeo.dispose();
      fgGeo.dispose();
      bgMat.dispose();
      fgMat.dispose();
    },
  };
  return group;
}

// Met à jour le remplissage de la barre selon un ratio [0..1].
export function setHealth(bar, ratio) {
  const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const { width, fg } = bar.userData;
  fg.scale.x = Math.max(r, 0.0001);
  fg.position.x = -(width * (1 - r)) / 2;
  fg.material.color.setHex(r > 0.5 ? 0x36d399 : r > 0.22 ? 0xe0b34b : 0xef4444);
}
