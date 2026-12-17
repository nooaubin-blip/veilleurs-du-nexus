// Orchestrateur de la scène 3D du plateau.
// Assemble : rendu WebGL, éclairage, caméra, plateau (board.js) et unités (units.js).
// Expose une API impérative consommée par le composant React <Board3D />.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { UNITS_BY_ID } from '@shared';
import { createBoard, tileToWorld } from './board.js';
import {
  createUnitModel,
  createTeamRing,
  createHealthBar,
  setHealth,
} from './units.js';

// Chargeur GLB optionnel : si des modèles existent dans /assets/models/{unitId}.glb
// on les utilise, sinon on garde le modèle procédural (jamais de chemin cassé).
const gltfLoader = new GLTFLoader();
const glbCache = new Map(); // unitId -> { status: 'loading' | 'ok' | 'error', scene? }

function qualityProfile(quality) {
  switch (quality) {
    case 'low':
      return { antialias: false, shadows: false, pixelRatio: 1, shadowSize: 0 };
    case 'medium':
      return { antialias: true, shadows: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), shadowSize: 512 };
    case 'high':
    default:
      return { antialias: true, shadows: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), shadowSize: 1024 };
  }
}

// Dispose récursivement les géométries et matériaux d'un objet 3D.
function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
    const mat = obj.material;
    if (mat) {
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose && m.dispose());
      else if (mat.dispose) mat.dispose();
    }
  });
}

export function createBattlefield(canvas, initialOptions = {}) {
  const options = {
    quality: 'high',
    reducedMotion: false,
    autoRotate: true,
    ...initialOptions,
  };

  let profile = qualityProfile(options.quality);

  // --- Rendu ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(profile.pixelRatio);
  renderer.shadowMap.enabled = profile.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // --- Scène & fond dégradé ---
  const scene = new THREE.Scene();
  scene.background = makeGradientTexture();

  // --- Caméra ---
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const CAM_RADIUS_XZ = 10.2;
  const CAM_HEIGHT = 9.2;
  const CAM_TARGET = new THREE.Vector3(0, 0.2, 0);
  let camAngle = Math.PI; // vue de face par défaut
  camera.position.set(0, CAM_HEIGHT, CAM_RADIUS_XZ);
  camera.lookAt(CAM_TARGET);

  // --- Éclairage ---
  const ambient = new THREE.AmbientLight(0x8ab0ff, 0.55);
  const hemi = new THREE.HemisphereLight(0x22d3ee, 0x1a1030, 0.5);
  const dir = new THREE.DirectionalLight(0xffffff, 1.1);
  dir.position.set(6, 12, 5);
  if (profile.shadows) {
    dir.castShadow = true;
    dir.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 40;
    dir.shadow.camera.left = -10;
    dir.shadow.camera.right = 10;
    dir.shadow.camera.top = 10;
    dir.shadow.camera.bottom = -10;
  }
  scene.add(ambient, hemi, dir);

  // --- Plateau ---
  const board = createBoard();
  scene.add(board.group);

  // Groupes contenant les unités (recrutement vs combat).
  const boardUnits = new THREE.Group();
  const combatUnits = new THREE.Group();
  scene.add(boardUnits, combatUnits);

  // --- État interne ---
  const views = new Map(); // instanceId -> group
  const callbacks = { onTileClick: null, onUnitClick: null, onUnitContext: null };
  const pointer = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();
  const tmpVec = new THREE.Vector3();

  let selection = { instanceId: null, accentMaterial: null };
  let rafId = 0;
  let disposed = false;

  const combat = {
    active: false,
    elapsed: 0,
    duration: 0,
    events: [],
    index: 0,
    onDone: null,
    finished: false,
  };

  // --- Création d'une vue d'unité ---
  function applyGlbIfAvailable(view, unitId) {
    const entry = glbCache.get(unitId);
    if (!entry || entry.status !== 'ok' || !entry.scene) return;
    const oldModel = view.userData.model;
    const clone = entry.scene.clone(true);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    clone.scale.multiplyScalar(view.userData.starScale);
    view.remove(oldModel);
    disposeObject(oldModel);
    view.add(clone);
    view.userData.model = clone;
  }

  function createUnitView(data, team) {
    const def = UNITS_BY_ID[data.unitId] || {};
    const group = new THREE.Group();
    const model = createUnitModel({
      unitId: data.unitId,
      color: data.color || def.color,
      role: def.role,
      star: data.star || 1,
    });
    group.add(model);
    group.add(createTeamRing(team));

    const bar = createHealthBar();
    bar.position.set(0, 1.3, 0);
    group.add(bar);

    const { x, z } = tileToWorld(data.row || 0, data.col || 0);
    const base = new THREE.Vector3(x, 0, z);
    group.position.copy(base);

    const maxHp = data.maxHp || 1;
    const hp = typeof data.hp === 'number' ? data.hp : maxHp;
    const star = data.star || 1;

    group.userData = {
      instanceId: data.instanceId,
      unitId: data.unitId,
      team,
      isUnit: true,
      model,
      base,
      target: base.clone(),
      lunge: new THREE.Vector3(),
      flash: 0,
      bar,
      hp,
      maxHp,
      dying: false,
      starScale: 0.9 + 0.12 * (star - 1),
      deathScale: 1,
      accentMaterial: model.userData.accentMaterial,
    };
    setHealth(bar, hp / maxHp);

    if (data.unitId) tryLoadUnit(data.unitId);
    applyGlbIfAvailable(group, data.unitId);
    return group;
  }

  function trackView(group) {
    views.set(group.userData.instanceId, group);
  }

  function removeView(instanceId) {
    const group = views.get(instanceId);
    if (!group) return;
    group.parent?.remove(group);
    disposeObject(group);
    views.delete(instanceId);
  }

  function clearGroup(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      disposeObject(child);
    }
    for (const key of [...views.keys()]) {
      if (views.get(key)?.parent === group) views.delete(key);
    }
  }

  // --- Modèles GLB optionnels ---
  function tryLoadUnit(unitId) {
    if (!unitId || glbCache.has(unitId)) return;
    glbCache.set(unitId, { status: 'loading' });
    gltfLoader.load(
      `/assets/models/${unitId}.glb`,
      (gltf) => {
        glbCache.set(unitId, { status: 'ok', scene: gltf.scene });
        // Remplace le procédural dans les vues existantes.
        for (const view of views.values()) {
          if (view.userData.unitId === unitId) applyGlbIfAvailable(view, unitId);
        }
      },
      undefined,
      () => {
        // Échec (404/parse) : on conserve le modèle procédural, silencieusement.
        glbCache.set(unitId, { status: 'error' });
      }
    );
  }

  // --- Boucle d'animation ---
  function updateViews(dt) {
    const lerp = Math.min(1, dt * 9);
    for (const view of views.values()) {
      const d = view.userData;
      // Interpolation de la position de base vers la cible.
      d.base.lerp(d.target, lerp);
      // Impulsion de « bond » d'attaque.
      d.lunge.multiplyScalar(Math.max(0, 1 - dt * 7));
      view.position.copy(d.base).add(d.lunge);
      // Clignotement de capacité.
      if (d.flash > 0) {
        d.flash = Math.max(0, d.flash - dt * 2.2);
        d.accentMaterial.emissiveIntensity = 0.35 + d.flash * 2.5;
      }
      // Mort : rétrécissement.
      if (d.dying) {
        d.deathScale = Math.max(0, d.deathScale - dt * 2.5);
        view.scale.setScalar(d.deathScale);
        if (d.deathScale <= 0.01) view.visible = false;
      }
      // Barre de vie face caméra.
      d.bar.lookAt(camera.position);
      // Bob du cristal arcaniste.
      if (d.model && !options.reducedMotion) {
        d.model.children.forEach((c) => {
          if (c.userData.floaty) c.position.y = 0.78 + Math.sin(performance.now() / 500) * 0.05;
        });
      }
    }
  }

  function applyEvent(ev) {
    const view = views.get(ev.id);
    if (!view) return;
    const d = view.userData;
    switch (ev.type) {
      case 'move': {
        const { x, z } = tileToWorld(ev.row, ev.col);
        d.target.set(x, 0, z);
        break;
      }
      case 'attack': {
        const target = views.get(ev.targetId);
        if (target) {
          tmpVec.copy(target.userData.base).sub(d.base);
          tmpVec.y = 0;
          if (tmpVec.lengthSq() > 0.0001) tmpVec.normalize();
          d.lunge.copy(tmpVec).multiplyScalar(0.32);
        }
        break;
      }
      case 'ability': {
        d.flash = 1;
        break;
      }
      case 'hit': {
        if (typeof ev.hp === 'number') {
          d.hp = ev.hp;
          setHealth(d.bar, d.hp / (d.maxHp || 1));
        }
        break;
      }
      case 'heal': {
        if (typeof ev.amount === 'number') {
          d.hp = Math.min(d.maxHp, d.hp + ev.amount);
          setHealth(d.bar, d.hp / (d.maxHp || 1));
        }
        break;
      }
      case 'death': {
        d.dying = true;
        d.deathScale = view.scale.x;
        break;
      }
      default:
        break;
    }
  }

  function stepCombat(dt) {
    combat.elapsed += dt;
    while (combat.index < combat.events.length && combat.events[combat.index].t <= combat.elapsed) {
      applyEvent(combat.events[combat.index]);
      combat.index += 1;
    }
    if (!combat.finished && combat.elapsed > combat.duration + 1.4) {
      combat.finished = true;
      const cb = combat.onDone;
      combat.onDone = null;
      if (cb) cb();
    }
  }

  function tick() {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (options.autoRotate && !options.reducedMotion) {
      camAngle += dt * 0.09;
    }
    camera.position.set(
      Math.sin(camAngle) * CAM_RADIUS_XZ,
      CAM_HEIGHT,
      Math.cos(camAngle) * CAM_RADIUS_XZ
    );
    camera.lookAt(CAM_TARGET);

    if (combat.active) stepCombat(dt);
    updateViews(dt);

    renderer.render(scene, camera);
  }

  // --- Interaction (raycaster) ---
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const unitRoots = [];
    for (const v of views.values()) if (v.visible) unitRoots.push(v);
    const unitHits = raycaster.intersectObjects(unitRoots, true);
    for (const hit of unitHits) {
      const id = findInstanceId(hit.object);
      if (id != null) return { type: 'unit', instanceId: id };
    }
    const tileHits = raycaster.intersectObjects(board.raycastTargets, false);
    if (tileHits.length) {
      const { row, col } = tileHits[0].object.userData;
      return { type: 'tile', row, col };
    }
    return null;
  }

  function findInstanceId(obj) {
    let node = obj;
    while (node) {
      if (node.userData && node.userData.isUnit) return node.userData.instanceId;
      node = node.parent;
    }
    return null;
  }

  function handleClick(ev) {
    const hit = pick(ev.clientX, ev.clientY);
    if (!hit) return;
    if (hit.type === 'unit') callbacks.onUnitClick?.(hit.instanceId);
    else callbacks.onTileClick?.({ row: hit.row, col: hit.col });
  }

  function handleContext(ev) {
    ev.preventDefault();
    const hit = pick(ev.clientX, ev.clientY);
    if (hit && hit.type === 'unit') callbacks.onUnitContext?.(hit.instanceId);
  }

  function handleResize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;

  // --- Montage ---
  handleResize();
  resizeObserver?.observe(canvas);
  window.addEventListener('resize', handleResize);
  canvas.addEventListener('click', handleClick);
  canvas.addEventListener('contextmenu', handleContext);
  tick();

  // --- API publique ---
  function setOptions(next) {
    Object.assign(options, next);
    if (next.quality) {
      profile = qualityProfile(options.quality);
      renderer.setPixelRatio(profile.pixelRatio);
      renderer.shadowMap.enabled = profile.shadows;
      dir.castShadow = profile.shadows;
      if (profile.shadows) dir.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
      dir.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function setBoard(boardData = []) {
    // Sort du mode combat et (re)affiche le plateau de recrutement.
    combat.active = false;
    combat.onDone = null;
    combat.finished = true;
    clearGroup(combatUnits);
    clearGroup(boardUnits);
    for (const entry of boardData) {
      if (!entry) continue;
      const view = createUnitView(
        { instanceId: entry.instanceId, unitId: entry.unitId, star: entry.star, row: entry.row, col: entry.col },
        'ally'
      );
      boardUnits.add(view);
      trackView(view);
    }
  }

  function playCombat(combatData) {
    if (!combatData) return;
    clearGroup(combatUnits);
    clearGroup(boardUnits);

    const all = [
      ...((combatData.allies && combatData.allies.units) || []),
      ...((combatData.enemies && combatData.enemies.units) || []),
    ];
    for (const u of all) {
      const team = u.team || (u.team === 'enemy' ? 'enemy' : 'ally');
      const view = createUnitView(u, team);
      combatUnits.add(view);
      trackView(view);
    }

    combat.active = true;
    combat.elapsed = 0;
    combat.duration = combatData.duration || 12;
    combat.events = [...(combatData.events || [])].sort((a, b) => a.t - b.t);
    combat.index = 0;
    combat.finished = false;
    combat.onDone = null;
  }

  function clearCombat() {
    combat.active = false;
    combat.onDone = null;
    combat.finished = true;
    clearGroup(combatUnits);
  }

  function setSelected(next = {}) {
    selection.instanceId = next.instanceId ?? null;
    // Surbrillance de la case choisie (or).
    board.clearHighlights();
    if (next.deployKeys) board.setDeployHighlights(next.deployKeys);
    if (next.tile) board.setSelectedTile(next.tile.row, next.tile.col);
    // Surbrillance de l'unité sélectionnée.
    for (const view of views.values()) {
      const mat = view.userData.accentMaterial;
      const on = view.userData.instanceId === selection.instanceId;
      if (mat) mat.emissiveIntensity = on ? 1.1 : 0.35;
    }
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    canvas.removeEventListener('click', handleClick);
    canvas.removeEventListener('contextmenu', handleContext);
    resizeObserver?.disconnect();
    clearGroup(boardUnits);
    clearGroup(combatUnits);
    board.dispose();
    if (scene.background && scene.background.dispose) scene.background.dispose();
    renderer.dispose();
  }

  return {
    renderer,
    scene,
    camera,
    setOptions,
    setBoard,
    playCombat,
    clearCombat,
    setSelected,
    onTileClick: (cb) => { callbacks.onTileClick = cb; },
    onUnitClick: (cb) => { callbacks.onUnitClick = cb; },
    onUnitContext: (cb) => { callbacks.onUnitContext = cb; },
    dispose,
  };
}

// Génère une texture de fond dégradé (haut sombre -> bas plus coloré).
function makeGradientTexture() {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a0f1a');
  grad.addColorStop(0.55, '#121a2e');
  grad.addColorStop(1, '#1b1030');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
