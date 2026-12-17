import { describe, it, expect } from 'vitest';
import { createPlayerState, placeUnit, buyUnit, moveUnit, toBench, maxUnits } from '../src/game/playerState.js';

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
});
