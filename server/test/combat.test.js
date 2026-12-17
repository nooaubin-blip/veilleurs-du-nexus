import { describe, it, expect } from 'vitest';
import { simulate, buildFightUnit } from '../src/game/combat.js';

function mk(unitId, team, id, row, col, star = 1) {
  return buildFightUnit({ instanceId: id, unitId, star, team, row, col });
}

describe('moteur de combat', () => {
  it('la meilleure unité l’emporte', () => {
    const allies = [mk('colosse', 'ally', 'a1', 3, 3)];
    const enemies = [mk('braise', 'enemy', 'e1', 0, 3)];
    const sim = simulate({ allies, enemies, seed: 42 });
    expect(sim.winner).toBe('ally');
    expect(sim.enemySurvivors).toBe(0);
  });

  it('est déterministe pour une même graine', () => {
    const build = () => ({
      allies: [mk('lame-aube', 'ally', 'a1', 3, 3), mk('ronce', 'ally', 'a2', 3, 2)],
      enemies: [mk('rempart', 'enemy', 'e1', 0, 3), mk('braise', 'enemy', 'e2', 0, 2)],
    });
    const s1 = simulate({ ...build(), seed: 7 });
    const s2 = simulate({ ...build(), seed: 7 });
    expect(s1.winner).toBe(s2.winner);
    expect(s1.events.length).toBe(s2.events.length);
    expect(s1.allySurvivors).toBe(s2.allySurvivors);
  });

  it('gère une équipe sans unité', () => {
    const sim = simulate({ allies: [], enemies: [mk('braise', 'enemy', 'e1', 0, 3)], seed: 1 });
    expect(sim.winner).toBe('enemy');
    expect(sim.allySurvivors).toBe(0);
  });

  it('les synergies Bastion augmentent l’armure de l’équipe', () => {
    const allies = [mk('rempart', 'ally', 'a1', 3, 3), mk('colosse', 'ally', 'a2', 3, 2)];
    const base = mk('braise', 'enemy', 'e1', 0, 3).armor;
    const sim = simulate({ allies, enemies: [mk('braise', 'enemy', 'e1', 0, 3)], seed: 3 });
    const rempart = sim.allies.find((u) => u.instanceId === 'a1');
    expect(rempart.armor).toBeGreaterThan(base);
  });
});
