// Orchestrateur de la scène 3D du plateau.
// Assemble : rendu WebGL (PBR + post-traitement), éclairage, caméra,
// plateau (board.js), unités articulées (units.js) et effets visuels.
// Expose une API impérative consommée par le composant React <Board3D />.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UNITS_BY_ID } from '@shared';
import { createBoard, tileToWorld } from './board.js';
import {
  createUnitModel,
  createTeamRing,
  createHealthBar,
  setHealth,
} from './units.js';

// Chargeur GLB optionnel : si des modèles existent dans /assets/models/{unitId}.glb
// on les utilise, sinon on garde le modèle articulé procédural (jamais de chemin cassé).
const gltfLoader = new GLTFLoader();
const glbCache = new Map(); // unitId -> { status: 'loading' | 'ok' | 'error', scene? }

function qualityProfile(quality) {
  switch (quality) {
    case 'low':
      return { antialias: false, shadows: false, pixelRatio: 1, shadowSize: 0, bloom: false, smaa: false };
    case 'medium':
      return {
        antialias: true,
        shadows: true,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
        shadowSize: 1024,
        bloom: true,
        smaa: false,
      };
    case 'high':
    default:
      return {
        antialias: true,
        shadows: true,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        shadowSize: 2048,
        bloom: true,
        smaa: true,
      };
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

// --- Effets visuels partagés ---------------------------------------------

const sparkTexture = makeRadialTexture();

function makeRadialTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTextSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 76px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, 128, 66);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.95, 0.48, 1);
  return { sprite, tex, mat };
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // --- Scène ---
  const scene = new THREE.Scene();
  scene.background = makeGradientTexture();
  scene.fog = new THREE.FogExp2(0x070b16, 0.018);

  // Environnement PBR (reflets doux sur les métaux).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  // --- Caméra ---
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  const CAM_RADIUS_XZ = 10.4;
  const CAM_HEIGHT = 8.6;
  const CAM_TARGET = new THREE.Vector3(0, 0.6, 0);
  let camAngle = 0; // vue depuis le camp du joueur par défaut
  camera.position.set(0, CAM_HEIGHT, CAM_RADIUS_XZ);
  camera.lookAt(CAM_TARGET);

  // --- Éclairage ---
  const ambient = new THREE.AmbientLight(0x6f8bd0, 0.35);
  const hemi = new THREE.HemisphereLight(0x4fb8ff, 0x241033, 0.7);

  const key = new THREE.DirectionalLight(0xfff2e0, 2.1);
  key.position.set(6, 13, 6);
  if (profile.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 44;
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 11;
    key.shadow.camera.bottom = -11;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
  }

  // Contre-jour coloré pour détacher les personnages du fond.
  const rim = new THREE.DirectionalLight(0x5fa8ff, 0.9);
  rim.position.set(-7, 6, -8);

  // Lumières d'ambiance par camp (cyan / pourpre).
  const teamA = new THREE.PointLight(0x2ea8ff, 18, 22, 2);
  teamA.position.set(0, 3.2, 6.5);
  const teamB = new THREE.PointLight(0xff4d6d, 16, 22, 2);
  teamB.position.set(0, 3.2, -6.5);

  scene.add(ambient, hemi, key, rim, teamA, teamB);

  // --- Post-traitement ---
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.7, 0.82);
  bloom.enabled = profile.bloom;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let smaa = null;
  if (profile.smaa) {
    smaa = new SMAAPass(1, 1);
    smaa.enabled = profile.smaa;
    composer.addPass(smaa);
  }

  // --- Plateau ---
  const board = createBoard();
  scene.add(board.group);

  // Poussières lumineuses en suspension pour l'atmosphère.
  const motes = createMotes();
  scene.add(motes);

  // Groupes contenant les unités (recrutement vs combat) et les effets.
  const boardUnits = new THREE.Group();
  const combatUnits = new THREE.Group();
  const vfxGroup = new THREE.Group();
  scene.add(boardUnits, combatUnits, vfxGroup);

  // --- État interne ---
  const views = new Map(); // instanceId -> group
  const effects = []; // effets actifs
  const callbacks = { onTileClick: null, onUnitClick: null, onUnitContext: null };
  const pointer = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();
  const tmpVec = new THREE.Vector3();

  let selection = { instanceId: null };
  let rafId = 0;
  let disposed = false;
  let time = 0;
  let hoverPending = null;

  const combat = {
    active: false,
    elapsed: 0,
    duration: 0,
    events: [],
    index: 0,
    onDone: null,
    finished: false,
  };

  // --- Effets visuels -----------------------------------------------------

  function addEffect(effect) {
    effects.push(effect);
    vfxGroup.add(effect.object);
  }

  function disposeEffect(effect) {
    vfxGroup.remove(effect.object);
    if (effect.dispose) effect.dispose();
    else disposeObject(effect.object);
  }

  // Étincelle d'impact.
  function spawnHitSpark(position, color = 0xffffff) {
    const mat = new THREE.SpriteMaterial({
      map: sparkTexture,
      color,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(position);
    addEffect({
      object: sprite,
      t: 0,
      update(e, dt) {
        e.t += dt;
        const k = Math.min(1, e.t / 0.28);
        sprite.scale.setScalar(0.25 + k * 0.95);
        mat.opacity = 1 - k;
        return k < 1;
      },
      dispose: () => mat.dispose(),
    });
  }

  // Onde de choc au sol (capacité / mort).
  function spawnShockwave(position, color = 0x22d3ee) {
    const geo = new THREE.RingGeometry(0.22, 0.42, 40);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(position.x, 0.05, position.z);
    addEffect({
      object: ring,
      t: 0,
      update(e, dt) {
        e.t += dt;
        const k = Math.min(1, e.t / 0.75);
        ring.scale.setScalar(0.4 + k * 3.2);
        mat.opacity = 0.85 * (1 - k);
        return k < 1;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  // Nombre flottant (dégâts / soin).
  function spawnFloatingText(position, text, color) {
    const { sprite, tex, mat } = makeTextSprite(text, color);
    const origin = position.clone();
    sprite.position.copy(origin);
    sprite.renderOrder = 30;
    addEffect({
      object: sprite,
      t: 0,
      update(e, dt) {
        e.t += dt;
        const k = Math.min(1, e.t / 0.95);
        sprite.position.y = origin.y + k * 0.85;
        mat.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        return k < 1;
      },
      dispose: () => {
        tex.dispose();
        mat.dispose();
      },
    });
  }

  function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i -= 1) {
      const alive = effects[i].update(effects[i], dt);
      if (!alive) {
        disposeEffect(effects[i]);
        effects.splice(i, 1);
      }
    }
  }

  function clearEffects() {
    for (const e of effects) disposeEffect(e);
    effects.length = 0;
  }

  // --- Création d'une vue d'unité -----------------------------------------

  function applyGlbIfAvailable(view, unitId) {
    const entry = glbCache.get(unitId);
    if (!entry || entry.status !== 'ok' || !entry.scene) return;
    const d = view.userData;
    const oldModel = d.model;
    const clone = entry.scene.clone(true);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    clone.scale.multiplyScalar(d.starScale);
    d.tumbler.remove(oldModel);
    disposeObject(oldModel);
    d.tumbler.add(clone);
    d.model = clone;
  }

  function createUnitView(data, team) {
    const def = UNITS_BY_ID[data.unitId] || {};
    const view = new THREE.Group(); // position monde (+ lunge)
    const stage = new THREE.Group(); // orientation (face à l'ennemi)
    const tumbler = new THREE.Group(); // chute/écrasement à la mort
    view.add(stage);
    stage.add(tumbler);

    const starScale = 0.86 + 0.11 * ((data.star || 1) - 1);
    const model = createUnitModel({
      unitId: data.unitId,
      color: data.color || def.color,
      role: def.role,
      faction: def.faction,
      star: data.star || 1,
    });
    tumbler.add(model);
    tumbler.add(createTeamRing(team));

    const bar = createHealthBar();
    bar.position.set(0, 1.4, 0);
    tumbler.add(bar);

    // Orientation : allié vers -Z (ennemis), ennemi vers +Z (joueur).
    stage.rotation.y = team === 'enemy' ? 0 : Math.PI;

    const { x, z } = tileToWorld(data.row || 0, data.col || 0);
    const base = new THREE.Vector3(x, 0, z);
    view.position.copy(base);

    const maxHp = data.maxHp || 1;
    const hp = typeof data.hp === 'number' ? data.hp : maxHp;

    view.userData = {
      instanceId: data.instanceId,
      unitId: data.unitId,
      team,
      isUnit: true,
      model,
      stage,
      tumbler,
      base,
      target: base.clone(),
      lunge: new THREE.Vector3(),
      bar,
      hp,
      maxHp,
      starScale,
      selected: false,
      accentMaterial: model.userData.accentMaterial,
      anim: {
        phase: Math.random() * Math.PI * 2,
        seed: Math.random() * Math.PI * 2,
        walkWeight: 0,
        attack: 0,
        flash: 0,
        react: 0,
        dying: false,
        deathT: 0,
      },
    };
    setHealth(bar, hp / maxHp);

    if (data.unitId) tryLoadUnit(data.unitId);
    applyGlbIfAvailable(view, data.unitId);
    return view;
  }

  function trackView(group) {
    views.set(group.userData.instanceId, group);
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
        for (const view of views.values()) {
          if (view.userData.unitId === unitId) applyGlbIfAvailable(view, unitId);
        }
      },
      undefined,
      () => {
        glbCache.set(unitId, { status: 'error' });
      }
    );
  }

  // --- Animation ----------------------------------------------------------

  function animateView(view, dt) {
    const d = view.userData;
    const rig = d.model?.userData?.rig;
    const a = d.anim;

    // Déplacement interpolé vers la case cible.
    d.base.lerp(d.target, Math.min(1, dt * 6));
    d.lunge.multiplyScalar(Math.max(0, 1 - dt * 7));
    view.position.copy(d.base).add(d.lunge);

    if (!rig) {
      d.bar.lookAt(camera.position);
      return;
    }

    const dist = d.base.distanceTo(d.target);
    const moving = dist > 0.02;
    if (moving) a.phase += dt * 11;
    a.walkWeight += ((moving ? 1 : 0) - a.walkWeight) * Math.min(1, dt * 8);
    const w = a.walkWeight;

    // Marche : balancement des jambes.
    const legSwing = Math.sin(a.phase) * 0.55 * w;
    rig.legR.root.rotation.x = legSwing;
    rig.legL.root.rotation.x = -legSwing;
    rig.legR.joint.rotation.x = Math.max(0, -Math.sin(a.phase)) * 0.5 * w;
    rig.legL.joint.rotation.x = Math.max(0, Math.sin(a.phase)) * 0.5 * w;

    // Bras : contre-balancement + respiration.
    const armIdle = Math.sin(time * 1.6 + a.seed) * 0.05;
    rig.armR.root.rotation.x = -legSwing * 0.7 + armIdle;
    rig.armL.root.rotation.x = legSwing * 0.7 - armIdle;

    // Hanches / buste.
    rig.hips.position.y =
      rig.baseHipY +
      Math.abs(Math.sin(a.phase)) * 0.045 * w +
      Math.sin(time * 1.8 + a.seed) * 0.01 * (1 - w);
    rig.hips.rotation.y = 0;
    rig.torso.rotation.x = 0.06 * w;
    rig.torso.rotation.y = 0;
    rig.head.rotation.y = Math.sin(time * 0.7 + a.seed) * 0.12;

    // Attaque : armé puis frappe.
    if (a.attack > 0) {
      a.attack = Math.max(0, a.attack - dt / 0.45);
      const p = 1 - a.attack;
      const swing = Math.sin(p * Math.PI);
      rig.armR.root.rotation.x = -0.4 - swing * 1.75;
      rig.torso.rotation.y = -swing * 0.4;
      rig.hips.rotation.y = swing * 0.22;
    }

    // Réaction à un coup : recul du buste.
    if (a.react > 0) {
      a.react = Math.max(0, a.react - dt / 0.3);
      const r = Math.sin(a.react * Math.PI);
      rig.torso.rotation.x -= 0.5 * r;
      rig.root.position.z = -0.09 * r;
    } else {
      rig.root.position.z = 0;
    }

    // Éléments flottants (cristaux, orbes).
    for (const f of rig.floaty) {
      f.position.y = (f.userData.baseY ?? 0.16) + Math.sin(time * 2 + a.seed) * 0.05;
      f.rotation.y += dt * 1.2;
    }

    // Flash de capacité.
    if (a.flash > 0) {
      a.flash = Math.max(0, a.flash - dt / 0.5);
      d.accentMaterial.emissiveIntensity = 0.55 + a.flash * 3.2;
    } else if (!d.selected) {
      d.accentMaterial.emissiveIntensity = 0.55;
    }

    // Mort : chute puis effacement.
    if (a.dying) {
      a.deathT += dt;
      const t = a.deathT;
      if (t < 0.7) {
        const k = t / 0.7;
        d.tumbler.rotation.x = -k * 1.35;
        d.tumbler.position.y = -k * 0.08;
      } else {
        const k = Math.min(1, (t - 0.7) / 0.35);
        d.tumbler.scale.setScalar(Math.max(0.001, 1 - k));
        if (k >= 1) view.visible = false;
      }
    }

    // Barre de vie face caméra.
    if (d.tumbler.scale.x > 0.05) d.bar.lookAt(camera.position);
  }

  function applyEvent(ev) {
    const view = views.get(ev.id);
    if (!view) return;
    const d = view.userData;
    const a = d.anim;
    switch (ev.type) {
      case 'move': {
        const { x, z } = tileToWorld(ev.row, ev.col);
        d.target.set(x, 0, z);
        break;
      }
      case 'attack': {
        const target = views.get(ev.targetId);
        a.attack = 1;
        if (target) {
          tmpVec.copy(target.userData.base).sub(d.base);
          tmpVec.y = 0;
          if (tmpVec.lengthSq() > 0.0001) tmpVec.normalize();
          d.lunge.copy(tmpVec).multiplyScalar(0.3);
        }
        break;
      }
      case 'ability': {
        a.flash = 1;
        spawnShockwave(d.base, d.team === 'enemy' ? 0xff4d6d : 0x35d0ff);
        break;
      }
      case 'hit': {
        if (typeof ev.hp === 'number') {
          const dmg = Math.max(0, Math.round(d.hp - ev.hp));
          d.hp = ev.hp;
          setHealth(d.bar, d.hp / (d.maxHp || 1));
          a.react = 1;
          const p = tmpVec.copy(d.base);
          p.y += 0.85;
          spawnHitSpark(p, d.team === 'enemy' ? 0xff6b6b : 0x9fe8ff);
          if (dmg > 0) spawnFloatingText(p, `-${dmg}`, '#ff8a8a');
        }
        break;
      }
      case 'heal': {
        if (typeof ev.amount === 'number') {
          const amt = Math.round(ev.amount);
          d.hp = Math.min(d.maxHp, d.hp + ev.amount);
          setHealth(d.bar, d.hp / (d.maxHp || 1));
          const p = tmpVec.copy(d.base);
          p.y += 0.9;
          spawnShockwave(d.base, 0x4ade80);
          spawnFloatingText(p, `+${amt}`, '#7ef0a5');
        }
        break;
      }
      case 'death': {
        a.dying = true;
        spawnShockwave(d.base, d.team === 'enemy' ? 0xff6b6b : 0x35d0ff);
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
    if (!combat.finished && combat.elapsed > combat.duration + 1.6) {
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
    time += dt;

    if (options.autoRotate && !options.reducedMotion) {
      camAngle += dt * 0.09;
    }
    camera.position.set(
      Math.sin(camAngle) * CAM_RADIUS_XZ,
      CAM_HEIGHT,
      Math.cos(camAngle) * CAM_RADIUS_XZ
    );
    camera.lookAt(CAM_TARGET);

    motes.rotation.y += dt * 0.015;
    motes.position.y = Math.sin(time * 0.25) * 0.25;

    if (combat.active) stepCombat(dt);
    for (const view of views.values()) animateView(view, dt);
    updateEffects(dt);
    updateHover();

    if (profile.bloom || profile.smaa) composer.render();
    else renderer.render(scene, camera);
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

  function handleMove(ev) {
    // Le survol est retraité une fois par image dans tick() (raycast throttlé).
    hoverPending = { x: ev.clientX, y: ev.clientY };
  }

  function updateHover() {
    if (!hoverPending) return;
    const { x, y } = hoverPending;
    hoverPending = null;
    const hit = pick(x, y);
    if (hit && hit.type === 'tile') {
      board.setHoverTile(hit.row, hit.col);
      canvas.style.cursor = 'pointer';
    } else {
      board.setHoverTile(null, null);
      canvas.style.cursor = hit && hit.type === 'unit' ? 'pointer' : 'default';
    }
  }

  function handleResize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(profile.pixelRatio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(profile.pixelRatio);
    composer.setSize(w, h);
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
  canvas.addEventListener('pointermove', handleMove);
  tick();

  // --- API publique ---
  function setOptions(next) {
    Object.assign(options, next);
    if (next.quality) {
      profile = qualityProfile(options.quality);
      renderer.shadowMap.enabled = profile.shadows;
      key.castShadow = profile.shadows;
      if (profile.shadows) key.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
      key.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      bloom.enabled = profile.bloom;
      if (smaa) smaa.enabled = profile.smaa;
      if (profile.smaa && !smaa) {
        smaa = new SMAAPass(1, 1);
        composer.addPass(smaa);
      }
      handleResize();
    }
  }

  function setBoard(boardData = []) {
    // Sort du mode combat et (re)affiche le plateau de recrutement.
    combat.active = false;
    combat.onDone = null;
    combat.finished = true;
    clearEffects();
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
    clearEffects();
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
    clearEffects();
    clearGroup(combatUnits);
  }

  function setSelected(next = {}) {
    selection.instanceId = next.instanceId ?? null;
    // Surbrillance de la case choisie (or) et des cases de déploiement.
    board.clearHighlights();
    if (next.deployKeys) board.setDeployHighlights(next.deployKeys);
    if (next.tile) board.setSelectedTile(next.tile.row, next.tile.col);
    // Surbrillance de l'unité sélectionnée.
    for (const view of views.values()) {
      const on = view.userData.instanceId === selection.instanceId;
      view.userData.selected = on;
      const mat = view.userData.accentMaterial;
      if (mat) mat.emissiveIntensity = on ? 1.15 : 0.55;
    }
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    canvas.removeEventListener('click', handleClick);
    canvas.removeEventListener('contextmenu', handleContext);
    canvas.removeEventListener('pointermove', handleMove);
    resizeObserver?.disconnect();
    clearEffects();
    clearGroup(boardUnits);
    clearGroup(combatUnits);
    disposeObject(motes);
    board.dispose();
    if (scene.background && scene.background.dispose) scene.background.dispose();
    envRT.dispose();
    pmrem.dispose();
    sparkTexture.dispose();
    composer.dispose?.();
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

// Champ de poussières lumineuses réparties autour de l'arène.
function createMotes() {
  const count = 160;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 26;
    positions[i * 3 + 1] = Math.random() * 9;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.08,
    map: sparkTexture,
    color: 0x9fd8ff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

// Génère une texture de fond dégradé (haut sombre -> bas plus coloré).
function makeGradientTexture() {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#050810');
  grad.addColorStop(0.45, '#0d1730');
  grad.addColorStop(0.78, '#141a3a');
  grad.addColorStop(1, '#2a1140');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
