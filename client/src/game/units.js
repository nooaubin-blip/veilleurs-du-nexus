// Modèles low-poly PROCÉDURAIRES des combattants (formes Three.js uniquement).
// Aucune dépendance à des fichiers .glb : le procédural sert toujours de
// base et de solution de secours (voir scene.js pour le chargement GLB optionnel).

import * as THREE from 'three';

// Petit générateur pseudo-aléatoire déterministe à partir d'une chaîne.
function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function makeMaterials(colorHex) {
  const color = new THREE.Color(colorHex);
  const accent = color.clone().offsetHSL(0, 0.05, 0.14);
  const body = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.5,
    metalness: 0.2,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: color,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.3,
    flatShading: true,
  });
  return { body, accentMat };
}

// Construit le modèle procédural d'une unité.
// def = { unitId, color, star, role }
export function createUnitModel(def = {}) {
  const role = def.role || 'Duelliste';
  const { body, accentMat } = makeMaterials(def.color || '#22d3ee');
  const star = def.star || 1;
  const group = new THREE.Group();
  const meshes = [];

  const add = (geo, mat, pos, rot) => {
    const mesh = new THREE.Mesh(geo, mat);
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    group.add(mesh);
    meshes.push(mesh);
    return mesh;
  };

  switch (role) {
    case 'Gardien': {
      // Torse massif + casque + écu.
      add(new THREE.CylinderGeometry(0.26, 0.34, 0.5, 6), body, [0, 0.45, 0]);
      add(new THREE.ConeGeometry(0.24, 0.32, 6), accentMat, [0, 0.86, 0]);
      add(new THREE.BoxGeometry(0.5, 0.42, 0.1), accentMat, [0, 0.5, -0.22]);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 5), body, [0.24, 0.28, 0]);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 5), body, [-0.24, 0.28, 0]);
      break;
    }
    case 'Duelliste': {
      // Silhouette effilée + lame.
      add(new THREE.ConeGeometry(0.28, 0.62, 5), body, [0, 0.4, 0]);
      add(new THREE.IcosahedronGeometry(0.15, 0), accentMat, [0, 0.8, 0]);
      add(new THREE.BoxGeometry(0.05, 0.5, 0.12), accentMat, [0.26, 0.55, 0.08], [0, 0, -0.3]);
      break;
    }
    case 'Arcaniste': {
      // Base + cristal flottant (octaèdre).
      add(new THREE.CylinderGeometry(0.16, 0.3, 0.4, 6), body, [0, 0.28, 0]);
      const crystal = add(new THREE.OctahedronGeometry(0.2, 0), accentMat, [0, 0.78, 0]);
      crystal.userData.floaty = true;
      add(new THREE.TorusGeometry(0.26, 0.03, 6, 12), body, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'Éclaireur': {
      // Grande silhouette fine + ailes.
      add(new THREE.ConeGeometry(0.2, 0.72, 5), body, [0, 0.45, 0]);
      add(new THREE.SphereGeometry(0.13, 6, 6), accentMat, [0, 0.86, 0]);
      add(new THREE.BoxGeometry(0.4, 0.06, 0.16), body, [0.24, 0.6, 0], [0, 0, 0.4]);
      add(new THREE.BoxGeometry(0.4, 0.06, 0.16), body, [-0.24, 0.6, 0], [0, 0, -0.4]);
      break;
    }
    case 'Médiateur': {
      // Orbe protecteur + anneau.
      add(new THREE.SphereGeometry(0.26, 8, 8), body, [0, 0.5, 0]);
      add(new THREE.IcosahedronGeometry(0.12, 0), accentMat, [0, 0.9, 0]);
      add(new THREE.TorusGeometry(0.34, 0.03, 6, 16), accentMat, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    default: {
      add(new THREE.ConeGeometry(0.25, 0.6, 6), body, [0, 0.4, 0]);
      add(new THREE.SphereGeometry(0.14, 6, 6), accentMat, [0, 0.82, 0]);
      break;
    }
  }

  // Légère variation d'orientation selon l'identifiant pour éviter l'uniformité.
  const seed = hashString(def.unitId || role);
  group.rotation.y = (seed % 360) * (Math.PI / 180);

  // Croissance selon les étoiles (fusion).
  const scale = 0.9 + 0.12 * (star - 1);
  group.scale.setScalar(scale);

  group.userData.meshes = meshes;
  group.userData.bodyMaterial = body;
  group.userData.accentMaterial = accentMat;
  return group;
}

// Anneau d'équipe au sol (cyan = allié, rouge = ennemi).
export function createTeamRing(team) {
  const color = team === 'enemy' ? 0xef4444 : 0x22d3ee;
  const geo = new THREE.RingGeometry(0.34, 0.46, 24);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.userData.dispose = () => {
    geo.dispose();
    mat.dispose();
  };
  return ring;
}

// Barre de vie (fond sombre + remplissage coloré), facturée « face caméra ».
export function createHealthBar({ width = 0.74, height = 0.1 } = {}) {
  const group = new THREE.Group();
  const bgGeo = new THREE.PlaneGeometry(width, height);
  const fgGeo = new THREE.PlaneGeometry(width, height);
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x0a0a0a,
    transparent: true,
    opacity: 0.75,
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
