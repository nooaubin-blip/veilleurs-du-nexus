import { describe, it, expect } from 'vitest';
import { createPlayerState, resolveCombines } from '../src/game/playerState.js';

describe('fusions (trois exemplaires -> une étoile)', () => {
  it('fusionne trois unités identiques en une unité 2 étoiles', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'braise', star: 1 };
    p.bench[1] = { instanceId: 'i2', unitId: 'braise', star: 1 };
    p.bench[2] = { instanceId: 'i3', unitId: 'braise', star: 1 };

    const upgrades = resolveCombines(p);
    expect(upgrades.length).toBe(1);
    expect(upgrades[0]).toEqual({ unitId: 'braise', star: 2 });

    const remaining = p.bench.filter(Boolean);
    expect(remaining.length).toBe(1);
    expect(remaining[0].star).toBe(2);
  });

  it('ne fusionne pas deux unités seulement', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.bench[0] = { instanceId: 'i1', unitId: 'ronce', star: 1 };
    p.bench[1] = { instanceId: 'i2', unitId: 'ronce', star: 1 };
    const upgrades = resolveCombines(p);
    expect(upgrades.length).toBe(0);
    expect(p.bench.filter(Boolean).length).toBe(2);
  });

  it('conserve la position de plateau pour l’unité améliorée', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.board.push({ instanceId: 'i1', unitId: 'braise', star: 1, row: 3, col: 4 });
    p.bench[0] = { instanceId: 'i2', unitId: 'braise', star: 1 };
    p.bench[1] = { instanceId: 'i3', unitId: 'braise', star: 1 };

    resolveCombines(p);
    const onBoard = p.board.find((b) => b.unitId === 'braise');
    expect(onBoard.star).toBe(2);
    expect(onBoard.row).toBe(3);
    expect(onBoard.col).toBe(4);
  });
});
