import { describe, expect, it } from 'vitest';
import { ARENAS, BATTLES, TERRAIN, arenaIdFor, getArena, terrainAt, type ArenaDefinition } from '../src/core/data/arenas';
import { arenaFor, fitBoardToArena, isPlaceable } from '../src/core/arena';
import { createGame } from '../src/core/game';
import { canMoveUnit } from '../src/core/board';
import { arrange } from '../src/core/ai';
import {
  attackSpeedOf,
  createCombat,
  rangeOf,
  simulateCombat,
  stepCombat,
  type ArmyUnit,
  type Combat,
  type Fighter,
} from '../src/core/combat';
import type { PlayerState, Random, Rank, UnitInstance } from '../src/core/types';

const never: Random = () => 0.999;
const u = (id: string, defId: string, row: number, col: number, rank: Rank = 1): ArmyUnit => ({ instanceId: id, defId, rank, position: { row, col } });
const fighter = (c: Combat, id: string): Fighter => c.fighters.find((f) => f.id === id)!;

function walkableHalf(a: ArenaDefinition, rows: number[]): number {
  return rows.reduce((n, r) => n + a.terrain[r].filter((t) => TERRAIN[t].walkable).length, 0);
}

/** ¿Hay camino caminando de la mitad del jugador a la del rival? */
function connected(a: ArenaDefinition): boolean {
  const seen = new Set<string>();
  const queue: [number, number][] = [];
  for (let c = 0; c < 7; c++) for (let r = 4; r < 8; r++) if (terrainAt(a, r, c).walkable) queue.push([r, c]);
  while (queue.length) {
    const [r, c] = queue.shift()!;
    const k = `${r}:${c}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (r < 4) return true;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 7 && terrainAt(a, nr, nc).walkable) queue.push([nr, nc]);
      }
  }
  return false;
}

describe('arenas', () => {
  it('hay 10 batallas más el campo de los bandidos, todas de 8 × 7', () => {
    expect(BATTLES).toHaveLength(10);
    expect(ARENAS).toHaveLength(11);
    for (const a of ARENAS) {
      expect(a.terrain, a.id).toHaveLength(8);
      for (const row of a.terrain) expect(row, a.id).toHaveLength(7);
    }
  });

  it('cada lado tiene lugar para 8 unidades y hay camino entre los dos', () => {
    for (const a of ARENAS) {
      expect(walkableHalf(a, [0, 1, 2, 3]), a.id).toBeGreaterThanOrEqual(12);
      expect(walkableHalf(a, [4, 5, 6, 7]), a.id).toBeGreaterThanOrEqual(12);
      expect(connected(a), a.id).toBe(true);
    }
  });

  it('las batallas son asimétricas: cada bando tiene su terreno', () => {
    for (const a of BATTLES) {
      const rotated = [...a.terrain].reverse().map((row) => [...row].reverse());
      expect(rotated, a.id).not.toEqual(a.terrain);
    }
  });

  it('tienen dificultad de 1 a 3, una regla y su texto', () => {
    for (const a of BATTLES) {
      expect([1, 2, 3]).toContain(a.difficulty);
      expect(a.rule, a.id).not.toBe('ninguna');
      expect(a.ruleText.length, a.id).toBeGreaterThan(10);
    }
  });

  it('contra bandidos se pelea en el campo; desde la ronda 4 rotan las 10 batallas', () => {
    const g = createGame(() => 0.42);
    expect([...g.arenaOrder].sort()).toEqual(BATTLES.map((b) => b.id).sort());
    expect(arenaIdFor({ ...g, round: 3 })).toBe('campo');
    expect(arenaIdFor({ ...g, round: 4 })).toBe(g.arenaOrder[0]);
    expect(arenaIdFor({ ...g, round: 14 })).toBe(g.arenaOrder[0]);
  });
});

describe('ubicación en el tablero', () => {
  const trafalgar = getArena('trafalgar');

  it('no se puede llevar una unidad al agua', () => {
    const g = createGame(() => 0.1);
    const state = {
      ...g,
      round: 4,
      arenaOrder: ['trafalgar', ...g.arenaOrder.filter((a) => a !== 'trafalgar')],
      player: { ...g.player, eternity: 3, bench: [{ instanceId: 'x', defId: 'wallace', rank: 1 as const, position: { bench: 0 } }, ...g.player.bench.slice(1)] },
    };
    // Fila 0 del jugador = fila 4 de la arena: "...~.~~" → columna 3 es agua.
    expect(canMoveUnit(state, 'x', { row: 0, col: 3 })).toMatch(/agua/);
    expect(canMoveUnit(state, 'x', { row: 0, col: 2 })).toBeNull();
  });

  it('al cambiar de arena, las unidades en el agua se corren a una casilla libre', () => {
    const g = createGame(() => 0.1);
    const player: PlayerState = { ...g.player, board: [{ instanceId: 'x', defId: 'wallace', rank: 1, position: { row: 0, col: 3 } }] };
    const fitted = fitBoardToArena(player, trafalgar, 'player');
    const pos = fitted.board[0].position as { row: number; col: number };
    expect(isPlaceable(trafalgar, 'player', pos.row, pos.col)).toBe(true);
  });

  it('la IA no ubica a nadie en el agua ni en obstáculos', () => {
    const g = createGame(() => 0.1);
    const bench = ['wallace', 'juana', 'boudica', 'guan-yu', 'lutero', 'confucio', 'yi', 'cesar'].map(
      (defId, i): UnitInstance => ({ instanceId: `b${i}`, defId, rank: 1, position: { bench: i } }),
    );
    const arranged = arrange({ ...g.rival, eternity: 8, bench: [...bench, null] }, getArena('stalingrado'), 'rival');
    expect(arranged.board).toHaveLength(8);
    for (const unit of arranged.board) {
      const pos = unit.position as { row: number; col: number };
      expect(isPlaceable(getArena('stalingrado'), 'rival', pos.row, pos.col)).toBe(true);
    }
  });
});

describe('terreno en combate', () => {
  it('una unidad en el agua se corre al empezar el combate', () => {
    // Trafalgar fila 7 (fondo del jugador): "~.....~" → la columna 0 es agua.
    const c = createCombat([u('a', 'wallace', 3, 0)], [u('b', 'bandido', 0, 3)], 'trafalgar');
    const f = fighter(c, 'p:a');
    expect(terrainAt(getArena('trafalgar'), f.cell.row, f.cell.col).walkable).toBe(true);
  });

  it('rodea el agua para llegar al rival y el combate termina', () => {
    const c = simulateCombat(createCombat([u('a', 'boudica', 3, 3, 3)], [u('b', 'bandido', 3, 3)], 'stalingrado'), never);
    expect(c.winner).toBe('player');
  });

  it('la colina da +1 de alcance a las unidades a distancia', () => {
    // Maipú fila 1 (mitad rival) "^^^^^.." → un rival en su fila 2, columna 3 queda en la arena (1, 3): colina.
    const c = createCombat([u('a', 'lutero', 3, 3)], [u('b', 'lutero', 2, 3)], 'maipu');
    expect(rangeOf(c, fighter(c, 'e:b'))).toBe(4);
    expect(rangeOf(c, fighter(c, 'p:a'))).toBe(3);
  });

  it('niebla de Austerlitz: −1 de alcance los primeros 6 s', () => {
    const c = createCombat([u('a', 'lutero', 3, 3)], [u('b', 'wallace', 0, 0)], 'austerlitz');
    expect(rangeOf(c, fighter(c, 'p:a'))).toBe(2);
    c.time = 7;
    expect(rangeOf(c, fighter(c, 'p:a'))).toBe(3);
  });

  it('invierno de Stalingrado: todos atacan 15% más lento', () => {
    const campo = createCombat([u('a', 'wallace', 0, 3)], [u('b', 'bandido', 0, 3)]);
    const nieve = createCombat([u('a', 'wallace', 0, 3)], [u('b', 'bandido', 0, 3)], 'stalingrado');
    expect(attackSpeedOf(nieve, fighter(nieve, 'p:a'))).toBeCloseTo(attackSpeedOf(campo, fighter(campo, 'p:a')) * 0.85);
  });

  it('emboscada de Teutoburgo: quien empieza en el bosque arranca con Determinación', () => {
    // Teutoburgo fila 7 "~T...T~": la columna 1 del fondo del jugador es bosque.
    const c = createCombat([u('a', 'guan-yu', 3, 1), u('b', 'wallace', 3, 3)], [], 'teutoburgo');
    expect(fighter(c, 'p:a').resolve).toBe(30);
    expect(fighter(c, 'p:b').resolve).toBe(0);
  });

  it('el barro hace más lento moverse', () => {
    const run = (arena: string) => {
      // El bandido está al fondo rival: Wallace cruza la fila 4 (barro en Sekigahara) y sigue.
      const c = createCombat([u('a', 'wallace', 3, 3)], [u('b', 'bandido', 3, 3)], arena);
      let t = 0;
      while (!c.over && fighter(c, 'p:a').cell.row > 3 && t < 400) {
        stepCombat(c, never);
        t++;
      }
      return t;
    };
    // Maratón tiene "carrera" (todo más rápido); comparamos campo contra Sekigahara (barro en el camino).
    expect(run('sekigahara')).toBeGreaterThan(run('campo'));
  });

  it('el plano de cada batalla permite un combate completo entre IAs', () => {
    for (const a of BATTLES) {
      const army = (side: string) => ['wallace', 'juana', 'lutero', 'guan-yu', 'yi'].map((d, i) => u(`${side}${i}`, d, i < 3 ? 0 : 3, i < 3 ? 2 + i : 2 + i - 3));
      const c = simulateCombat(createCombat(army('a'), army('b'), a.id), never);
      expect(c.over, a.id).toBe(true);
      expect(arenaFor({ round: 4, arenaOrder: [a.id] }).id).toBe(a.id);
    }
  });
});
