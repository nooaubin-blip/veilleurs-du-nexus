import { describe, it, expect } from 'vitest';
import {
  createPlayerState,
  placeUnit,
  buyUnit,
  moveUnit,
  toBench,
  maxUnits,
  equipItem,
  unequipItem,
  grantRandomItem,
  grantDraft,
  pickDraft,
  shouldGrantItem,
  isDraftRound,
} from '../src/game/playerState.js';
import { ITEM_SLOTS_PER_UNIT } from '../../shared/src/index.js';
import { mulberry32 } from '../src/game/rng.js';

describe('validation des actions du joueur', () => {
  it('refuse le placement hors de la zone du joueur', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    expect(placeUnit(p, 'i1', 0, 0).ok).toBe(false);
  });

  it('place une unité dans la zone du joueur', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    expect(placeUnit(p, 'i1', 3, 2).ok).toBe(true);
    expect(p.board.length).toBe(1);
  });

  it('refuse de dépasser le nombre maximum d’unités (niveau)', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    expect(maxUnits(p)).toBe(2);
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    p.bench[1] = { instanceId: 'i2', unitId: 'rempart', star: 1 };
    p.bench[2] = { instanceId: 'i3', unitId: 'ronce', star: 1 };
    expect(placeUnit(p, 'i1', 3, 0).ok).toBe(true);
    expect(placeUnit(p, 'i2', 3, 1).ok).toBe(true);
    expect(placeUnit(p, 'i3', 3, 2).ok).toBe(false);
  });

  it('refuse deux unités sur la même case', () => {
    const p = createPlayerState({ id: 'p2', name: 'Test' });
    p.level = 5;
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    p.bench[1] = { instanceId: 'i2', unitId: 'ronce', star: 1 };
    placeUnit(p, 'i1', 3, 3);
    expect(placeUnit(p, 'i2', 3, 3).ok).toBe(false);
  });

  it('refuse l’achat sans or suffisant', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.gold = 0;
    p.shop[0] = 'colosse';
    expect(buyUnit(p, 0).ok).toBe(false);
  });

  it('renvoie une unité du plateau vers la réserve', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    placeUnit(p, 'i1', 3, 3);
    expect(toBench(p, 'i1').ok).toBe(true);
    expect(p.board.length).toBe(0);
    expect(p.bench.some((b) => b && b.instanceId === 'i1')).toBe(true);
  });

  it('équipe un objet de l’inventaire sur une unité', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1, items: [] };
    p.items.push({ instanceId: 'it1', itemId: 'eclat-lame' });
    expect(equipItem(p, 'i1', 'it1').ok).toBe(true);
    expect(p.items.length).toBe(0);
    expect(p.bench[0].items.length).toBe(1);
  });

  it('refuse un objet au-delà du nombre d’emplacements', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1, items: [] };
    for (let i = 0; i < ITEM_SLOTS_PER_UNIT; i += 1) {
      p.items.push({ instanceId: `it${i}`, itemId: 'eclat-lame' });
      expect(equipItem(p, 'i1', `it${i}`).ok).toBe(true);
    }
    p.items.push({ instanceId: 'itX', itemId: 'eclat-lame' });
    expect(equipItem(p, 'i1', 'itX').ok).toBe(false);
  });

  it('retire un objet et le renvoie à l’inventaire', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1, items: [] };
    p.items.push({ instanceId: 'it1', itemId: 'eclat-lame' });
    equipItem(p, 'i1', 'it1');
    expect(unequipItem(p, 'i1', 'it1').ok).toBe(true);
    expect(p.items.some((it) => it.instanceId === 'it1')).toBe(true);
    expect(p.bench[0].items.length).toBe(0);
  });

  it('crédite des objets sur les manches prévues', () => {
    expect(shouldGrantItem(1)).toBe(true);
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    grantRandomItem(p, mulberry32(1), 1);
    expect(p.items.length).toBe(1);
  });

  it('offre un carrousel et place l’unité choisie en réserve', () => {
    expect(isDraftRound(1)).toBe(true);
    expect(isDraftRound(2)).toBe(false);
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    grantDraft(p, mulberry32(7));
    expect(Array.isArray(p.draft)).toBe(true);
    expect(p.draft.length).toBeGreaterThan(0);
    const chosen = p.draft[0];
    expect(pickDraft(p, 0).ok).toBe(true);
    expect(p.bench.filter(Boolean).length).toBe(1);
    expect(p.bench.some((b) => b && b.unitId === chosen)).toBe(true);
    expect(p.draft).toBe(null);
  });
});
