// Construction du plateau 3D : 4 rangées × 7 colonnes.
// Rangées 0-1 = zone ennemie, rangées 2-3 = zone joueur (couleurs distinctes).

import * as THREE from 'three';
import { BOARD_ROWS, BOARD_COLS, PLAYER_ROWS } from '@shared';

export const TILE_SIZE = 1.05; // taille de la tuile
export const TILE_GAP = 0.14; // espace entre les tuiles
export const CELL = TILE_SIZE + TILE_GAP; // pas d'une tuile à l'autre

// Couleurs de sol des deux camps.
const PLAYER_TILE_COLOR = 0x14384a; // zone joueur : cyan sombre
const ENEMY_TILE_COLOR = 0x3a1f2c; // zone ennemie : pourpre sombre
const HIGHLIGHT_COLOR = 0x22d3ee; // accent cyan
const SELECT_COLOR = 0xe0b34b; // accent or

// Convertit une coordonnée (ligne, colonne) en position monde (x, z).
export function tileToWorld(row, col) {
  const x = (col - (BOARD_COLS - 1) / 2) * CELL;
  const z = (row - (BOARD_ROWS - 1) / 2) * CELL;
  return { x, z };
}

// Construit le plateau (tuiles + socle) et renvoie une API de manipulation.
export function createBoard() {
  const group = new THREE.Group();
  const tiles = [];
  const tileByKey = new Map();

  const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.2, TILE_SIZE * 0.96);

  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const isPlayer = PLAYER_ROWS.includes(row);
      const material = new THREE.MeshStandardMaterial({
        color: isPlayer ? PLAYER_TILE_COLOR : ENEMY_TILE_COLOR,
        roughness: 0.85,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(tileGeo, material);
      const { x, z } = tileToWorld(row, col);
      mesh.position.set(x, -0.1, z);
      mesh.receiveShadow = true;
      mesh.userData = {
        type: 'tile',
        row,
        col,
        isPlayer,
        baseEmissive: 0x000000,
      };
      group.add(mesh);
      tiles.push(mesh);
      tileByKey.set(`${row},${col}`, mesh);
    }
  }

  // Socle sous le plateau pour l'ancrage visuel.
  const baseGeo = new THREE.BoxGeometry(
    BOARD_COLS * CELL + 0.6,
    0.4,
    BOARD_ROWS * CELL + 0.6
  );
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0c1220,
    roughness: 1,
    metalness: 0,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.42;
  base.receiveShadow = true;
  group.add(base);

  function setEmissive(tile, hex, intensity = 0.6) {
    tile.material.emissive.setHex(hex);
    tile.material.emissiveIntensity = intensity;
  }

  // Surligne les cases valides de déploiement (Set de clés "row,col").
  function setDeployHighlights(keys) {
    for (const tile of tiles) {
      const key = `${tile.userData.row},${tile.userData.col}`;
      if (keys && keys.has(key)) {
        setEmissive(tile, HIGHLIGHT_COLOR, 0.85);
      } else {
        setEmissive(tile, tile.userData.baseEmissive, 0);
      }
    }
  }

  // Surligne une case sélectionnée (or).
  function setSelectedTile(row, col) {
    for (const tile of tiles) {
      if (tile.userData.row === row && tile.userData.col === col) {
        setEmissive(tile, SELECT_COLOR, 0.9);
      }
    }
  }

  function clearHighlights() {
    for (const tile of tiles) {
      setEmissive(tile, tile.userData.baseEmissive, 0);
    }
  }

  function dispose() {
    tileGeo.dispose();
    baseGeo.dispose();
    for (const tile of tiles) tile.material.dispose();
    baseMat.dispose();
  }

  return {
    group,
    tiles,
    tileByKey,
    raycastTargets: tiles,
    setDeployHighlights,
    setSelectedTile,
    clearHighlights,
    dispose,
  };
}
