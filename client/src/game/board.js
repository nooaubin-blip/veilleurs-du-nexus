// Construction du plateau 3D : 4 rangées × 7 colonnes, sur une arène éclairée.
// Rangées 0-1 = zone ennemie, rangées 2-3 = zone joueur (couleurs distinctes).
// Chaque case est une dalle arrondie avec un liseré lumineux ; un sol métallique
// quadrillé et un cadre périphérique donnent un aspect « arène de jeu ».

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD_ROWS, BOARD_COLS, PLAYER_ROWS } from '@shared';

export const TILE_SIZE = 1.05; // taille de la tuile
export const TILE_GAP = 0.14; // espace entre les tuiles
export const CELL = TILE_SIZE + TILE_GAP; // pas d'une tuile à l'autre

const TILE_HEIGHT = 0.2;
const TILE_TOP = 0; // la surface praticable est à y = 0

// Couleurs de sol des deux camps.
const PLAYER_TILE_COLOR = 0x18465c; // zone joueur : cyan sombre
const ENEMY_TILE_COLOR = 0x4a2536; // zone ennemie : pourpre sombre
const DEPLOY_COLOR = 0x22d3ee; // accent cyan
const SELECT_COLOR = 0xe0b34b; // accent or
const HOVER_COLOR = 0x9fe8ff;

// Convertit une coordonnée (ligne, colonne) en position monde (x, z).
export function tileToWorld(row, col) {
  const x = (col - (BOARD_COLS - 1) / 2) * CELL;
  const z = (row - (BOARD_ROWS - 1) / 2) * CELL;
  return { x, z };
}

// Texture de sol : quadrillage fin sur fond sombre + vignette radiale.
function makeGridTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(90,150,200,0.22)';
  ctx.lineWidth = 2;
  const step = size / 8;
  for (let i = 0; i <= 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Texture de liseré : contour arrondi lumineux sur fond transparent.
function makeEdgeTexture(color) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  const r = 22;
  const m = 10;
  ctx.beginPath();
  ctx.moveTo(m + r, m);
  ctx.arcTo(size - m, m, size - m, size - m, r);
  ctx.arcTo(size - m, size - m, m, size - m, r);
  ctx.arcTo(m, size - m, m, m, r);
  ctx.arcTo(m, m, size - m, m, r);
  ctx.closePath();
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Construit le plateau (arène + tuiles) et renvoie une API de manipulation.
export function createBoard() {
  const group = new THREE.Group();
  const tiles = [];
  const tileByKey = new Map();

  const boardW = BOARD_COLS * CELL + 0.7;
  const boardD = BOARD_ROWS * CELL + 0.7;

  // --- Sol de l'arène ---
  const gridTex = makeGridTexture();
  gridTex.repeat.set(boardW / 2.2, boardD / 2.2);
  const arenaGeo = new THREE.PlaneGeometry(boardW + 8, boardD + 8);
  const arenaMat = new THREE.MeshStandardMaterial({
    color: 0x0a1220,
    map: gridTex,
    roughness: 0.34,
    metalness: 0.72,
  });
  const arena = new THREE.Mesh(arenaGeo, arenaMat);
  arena.rotation.x = -Math.PI / 2;
  arena.position.y = -0.5;
  arena.receiveShadow = true;
  group.add(arena);

  // Socle sombre sous les tuiles (ancrage visuel).
  const baseGeo = new RoundedBoxGeometry(boardW, 0.42, boardD, 3, 0.09);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x0b1322, roughness: 0.65, metalness: 0.55 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.32;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // --- Tuiles ---
  const tileGeo = new RoundedBoxGeometry(TILE_SIZE * 0.96, TILE_HEIGHT, TILE_SIZE * 0.96, 3, 0.055);
  const edgeTexPlayer = makeEdgeTexture('rgba(70,215,255,0.95)');
  const edgeTexEnemy = makeEdgeTexture('rgba(255,110,140,0.95)');

  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const isPlayer = PLAYER_ROWS.includes(row);
      const material = new THREE.MeshStandardMaterial({
        color: isPlayer ? PLAYER_TILE_COLOR : ENEMY_TILE_COLOR,
        roughness: 0.55,
        metalness: 0.4,
        emissive: 0x000000,
        emissiveIntensity: 0,
      });
      const mesh = new THREE.Mesh(tileGeo, material);
      const { x, z } = tileToWorld(row, col);
      mesh.position.set(x, TILE_TOP - TILE_HEIGHT / 2, z);
      mesh.receiveShadow = true;
      mesh.userData = {
        type: 'tile',
        row,
        col,
        isPlayer,
        state: 'none',
      };

      // Liseré lumineux posé sur le dessus de la case.
      const edgeGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.9, TILE_SIZE * 0.9);
      const edgeMat = new THREE.MeshBasicMaterial({
        map: isPlayer ? edgeTexPlayer : edgeTexEnemy,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const edge = new THREE.Mesh(edgeGeo, edgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(x, TILE_TOP + 0.006, z);
      edge.renderOrder = 3;
      group.add(edge);

      mesh.userData.edge = edge;
      group.add(mesh);
      tiles.push(mesh);
      tileByKey.set(`${row},${col}`, mesh);
    }
  }

  // --- Cadre périphérique lumineux ---
  const frame = new THREE.Group();
  const frameMat = new THREE.MeshBasicMaterial({
    color: 0x2ea8ff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halfW = boardW / 2;
  const halfD = boardD / 2;
  const barX = new THREE.BoxGeometry(boardW, 0.02, 0.06);
  const barZ = new THREE.BoxGeometry(0.06, 0.02, boardD);
  const mkBar = (geo, x, z) => {
    const m = new THREE.Mesh(geo, frameMat);
    m.position.set(x, -0.08, z);
    frame.add(m);
    return m;
  };
  mkBar(barX, 0, -halfD);
  mkBar(barX, 0, halfD);
  mkBar(barZ, -halfW, 0);
  mkBar(barZ, halfW, 0);
  group.add(frame);

  // --- États visuels des tuiles ---
  function refreshTile(tile) {
    const { state } = tile.userData;
    let emissive = 0x000000;
    let intensity = 0;
    if (state === 'select') {
      emissive = SELECT_COLOR;
      intensity = 1.05;
    } else if (state === 'deploy') {
      emissive = DEPLOY_COLOR;
      intensity = 0.85;
    } else if (state === 'hover') {
      emissive = HOVER_COLOR;
      intensity = 0.32;
    }
    tile.material.emissive.setHex(emissive);
    tile.material.emissiveIntensity = intensity;
    if (tile.userData.edge) {
      const edge = tile.userData.edge;
      edge.material.opacity =
        state === 'select' ? 0.95 : state === 'deploy' ? 0.85 : state === 'hover' ? 0.7 : 0.55;
      edge.material.color.setHex(state === 'none' ? 0xffffff : emissive);
    }
  }

  function setTileState(tile, state) {
    tile.userData.state = state;
    refreshTile(tile);
  }

  // Surligne les cases valides de déploiement (Set de clés "row,col").
  function setDeployHighlights(keys) {
    for (const tile of tiles) {
      const key = `${tile.userData.row},${tile.userData.col}`;
      const active = keys && keys.has(key);
      setTileState(tile, active ? 'deploy' : 'none');
    }
  }

  // Surligne une case sélectionnée (or).
  function setSelectedTile(row, col) {
    for (const tile of tiles) {
      if (tile.userData.row === row && tile.userData.col === col) setTileState(tile, 'select');
    }
  }

  // Surligne la case survolée (doux).
  function setHoverTile(row, col) {
    for (const tile of tiles) {
      const isHover =
        row != null && tile.userData.row === row && tile.userData.col === col;
      if (isHover) {
        if (tile.userData.state === 'none') setTileState(tile, 'hover');
      } else if (tile.userData.state === 'hover') {
        setTileState(tile, 'none');
      }
    }
  }

  function clearHighlights() {
    for (const tile of tiles) setTileState(tile, 'none');
  }

  function dispose() {
    tileGeo.dispose();
    baseGeo.dispose();
    arenaGeo.dispose();
    arenaMat.dispose();
    gridTex.dispose();
    baseMat.dispose();
    edgeTexPlayer.dispose();
    edgeTexEnemy.dispose();
    for (const tile of tiles) {
      tile.material.dispose();
      if (tile.userData.edge) {
        tile.userData.edge.geometry.dispose();
        tile.userData.edge.material.dispose();
      }
    }
    barX.dispose();
    barZ.dispose();
    frameMat.dispose();
  }

  return {
    group,
    tiles,
    tileByKey,
    raycastTargets: tiles,
    setDeployHighlights,
    setSelectedTile,
    setHoverTile,
    clearHighlights,
    dispose,
  };
}
