import { describe, it, expect } from 'vitest';
import { createPlayerState, applyRoundIncome, buyXp, rollShop } from '../src/game/playerState.js';
import { mulberry32 } from '../src/game/rng.js';

describe('économie', () => {
  it('calcule des intérêts d’1 pièce par tranche de 10', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.gold = 37;
    const { interest } = applyRoundIncome(p);
    expect(interest).toBe(3);
    expect(p.gold).toBe(37 + 5 + 3);
  });

  it('plafonne les intérêts à 5', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.gold = 80;
    const { interest } = applyRoundIncome(p);
    expect(interest).toBe(5);
  });

  it('achète de l’expérience et monte de niveau', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.gold = 10;
    const res = buyXp(p);
    expect(res.ok).toBe(true);
    expect(p.gold).toBe(6);
    expect(p.level).toBe(3);
  });

  it('refuse l’achat d’expérience sans or', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    p.gold = 0;
    expect(buyXp(p).ok).toBe(false);
  });

  it('tire une boutique complète de 5 emplacements', () => {
    const p = createPlayerState({ id: 'p1', name: 'Test' });
    rollShop(p, mulberry32(123));
    expect(p.shop.length).toBe(5);
    expect(p.shop.every(Boolean)).toBe(true);
  });
});
