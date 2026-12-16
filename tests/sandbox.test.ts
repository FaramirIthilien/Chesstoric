import { describe, expect, it } from 'vitest';
import {
  createSandbox,
  fromArena,
  placeUnit,
  removeUnit,
  runBatch,
  sandboxCombat,
  setSide,
  swapSides,
  unitAtArena,
} from '../src/core/sandbox';
import { toArena } from '../src/core/combat';
import type { Random } from '../src/core/types';

function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('simulador de combate', () => {
  it('fromArena es la inversa de toArena para los dos lados', () => {
    for (const side of ['player', 'enemy'] as const) {
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 7; col++) {
          expect(fromArena(toArena(side, { row, col }))).toEqual({ side, row, col });
        }
      }
    }
  });

  it('pone, reemplaza y saca unidades en la arena', () => {
    let s = createSandbox();
    s = placeUnit(s, { row: 4, col: 3 }, 'wallace', 2);
    s = placeUnit(s, { row: 3, col: 3 }, 'bandido', 1);
    expect(s.player).toEqual([expect.objectContaining({ defId: 'wallace', rank: 2, position: { row: 0, col: 3 } })]);
    expect(s.enemy).toEqual([expect.objectContaining({ defId: 'bandido', position: { row: 0, col: 3 } })]);
    s = placeUnit(s, { row: 4, col: 3 }, 'guan-yu', 3);
    expect(s.player).toHaveLength(1);
    expect(unitAtArena(s, { row: 4, col: 3 })?.defId).toBe('guan-yu');
    s = removeUnit(s, { row: 4, col: 3 });
    expect(s.player).toEqual([]);
  });

  it('copia un tablero de la partida y puede intercambiar los lados', () => {
    let s = setSide(createSandbox(), 'player', [
      { instanceId: 'u1', defId: 'juana', rank: 1, position: { row: 0, col: 2 } },
      { instanceId: 'u2', defId: 'isabel', rank: 1, position: { bench: 0 } },
    ]);
    expect(s.player.map((u) => u.defId)).toEqual(['juana']);
    s = swapSides(s);
    expect(s.enemy.map((u) => u.defId)).toEqual(['juana']);
    expect(s.player).toEqual([]);
  });

  it('el combate del simulador usa los dos lados', () => {
    let s = createSandbox();
    s = placeUnit(s, { row: 4, col: 3 }, 'boudica', 2);
    s = placeUnit(s, { row: 3, col: 3 }, 'bandido', 1);
    const c = sandboxCombat(s);
    expect(c.fighters.map((f) => f.side)).toEqual(['player', 'enemy']);
  });

  it('corre muchos combates y suma estadísticas que cierran', () => {
    let s = createSandbox();
    s = placeUnit(s, { row: 4, col: 2 }, 'wallace', 1);
    s = placeUnit(s, { row: 4, col: 4 }, 'guan-yu', 1);
    s = placeUnit(s, { row: 3, col: 2 }, 'musashi', 1);
    s = placeUnit(s, { row: 3, col: 4 }, 'confucio', 1);
    const stats = runBatch(s, 30, seeded(4));
    expect(stats.wins + stats.losses + stats.draws).toBe(30);
    expect(stats.avgTime).toBeGreaterThan(0);
    expect(stats.avgTime).toBeLessThanOrEqual(30);
    expect(stats.swiftWins).toBeLessThanOrEqual(stats.wins);
  });

  it('un Élite le gana siempre a un bandido', () => {
    let s = createSandbox();
    s = placeUnit(s, { row: 4, col: 3 }, 'saladino', 3);
    s = placeUnit(s, { row: 3, col: 3 }, 'bandido', 1);
    expect(runBatch(s, 10, seeded(5)).wins).toBe(10);
  });
});
