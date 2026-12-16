import { describe, expect, it } from 'vitest';
import {
  COMBAT_PACE,
  MAX_COMBAT_TIME,
  armorOf,
  attackOf,
  attackSpeedOf,
  combatResult,
  createCombat,
  isBanished,
  resolvePerSecond,
  simulateCombat,
  stepCombat,
  techOf,
  toArena,
  type ArmyUnit,
  type Combat,
  type Fighter,
} from '../src/core/combat';
import { getUnit } from '../src/core/data/units';
import { banditWave } from '../src/core/data/bandits';
import type { Random, Rank } from '../src/core/types';

const never: Random = () => 0.999; // nunca esquiva ni hace crítico
const u = (id: string, defId: string, row: number, col: number, rank: Rank = 1): ArmyUnit => ({
  instanceId: id,
  defId,
  rank,
  position: { row, col },
});
const fighter = (c: Combat, id: string): Fighter => c.fighters.find((f) => f.id === id)!;
const run = (c: Combat, seconds: number) => {
  for (let t = 0; t < seconds && !c.over; t += 0.05) stepCombat(c, never);
  return c;
};

describe('arena', () => {
  it('el jugador queda abajo y el rival arriba, girado 180°', () => {
    expect(toArena('player', { row: 0, col: 0 })).toEqual({ row: 4, col: 0 });
    expect(toArena('enemy', { row: 0, col: 0 })).toEqual({ row: 3, col: 6 });
    expect(toArena('enemy', { row: 3, col: 6 })).toEqual({ row: 0, col: 0 });
  });

  it('escala vida y ataque por rango', () => {
    const c = createCombat([u('a', 'guan-yu', 0, 3, 2)], [u('b', 'guan-yu', 0, 3, 3)]);
    expect(fighter(c, 'p:a').maxHp).toBe(Math.round(620 * 1.8));
    expect(fighter(c, 'e:b').stats.attack).toBe(Math.round(55 * 3.2));
  });

  it('un tablero vacío pierde sin pelear', () => {
    const c = createCombat([], [u('b', 'wallace', 0, 3)]);
    expect(c.over).toBe(true);
    expect(c.winner).toBe('enemy');
  });
});

describe('combate', () => {
  it('termina, tiene ganador y es determinista con el mismo azar', () => {
    const make = () => createCombat([u('a', 'boudica', 0, 3)], banditWave(2));
    let seed = 3;
    const r1: Random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const a = simulateCombat(make(), r1);
    seed = 3;
    const b = simulateCombat(make(), r1);
    expect(a.over).toBe(true);
    expect(a.winner).toBe('player');
    expect(b.time).toBe(a.time);
    expect(combatResult(a)).toEqual(combatResult(b));
  });

  it('nunca pasa de 30 s: si se llega, es empate', () => {
    const c = createCombat([u('a', 'juana', 3, 0)], [u('b', 'juana', 3, 0)]);
    // Las dos en la fila de atrás y en esquinas opuestas: igual se encuentran, pero el tope existe.
    simulateCombat(c, never);
    expect(c.time).toBeLessThanOrEqual(MAX_COMBAT_TIME);
    if (c.time >= MAX_COMBAT_TIME) expect(c.winner).toBe('draw');
  });

  it('aplica la fórmula de daño: ataque × 100 / (100 + armadura), con el ritmo del combate', () => {
    const c = createCombat([u('a', 'guan-yu', 0, 3)], [u('b', 'bandido', 0, 3)]);
    // Se encuentran: el bandido queda adelante de Guan Yu.
    run(c, 3);
    const bandit = fighter(c, 'e:b');
    const expected = Math.round((55 * COMBAT_PACE * 100) / (100 + 10));
    expect(bandit.maxHp - bandit.hp).toBeGreaterThan(0);
    expect((bandit.maxHp - bandit.hp) % expected).toBe(0);
  });

  it('el resultado cuenta sobrevivientes y caídos sin invocaciones', () => {
    const c = simulateCombat(createCombat([u('a', 'gengis', 0, 3, 2)], banditWave(1)), never);
    const result = combatResult(c);
    expect(result.winner).toBe('player');
    expect(result.player.survivors).toEqual([{ defId: 'gengis', rank: 2 }]);
    expect(result.enemy.fallen).toBe(2);
  });
});

describe('sinergias en combate', () => {
  it('Héroe da armadura solo a los Héroes', () => {
    const c = createCombat([u('a', 'wallace', 0, 2), u('b', 'juana', 0, 3), u('c', 'guan-yu', 0, 4)], []);
    expect(armorOf(c, fighter(c, 'p:a'))).toBe(getUnit('wallace').baseStats.armor + 10);
    expect(armorOf(c, fighter(c, 'p:c'))).toBe(getUnit('guan-yu').baseStats.armor);
  });

  it('Antigüedad suma vida a todo el equipo al empezar', () => {
    const c = createCombat([u('a', 'guan-yu', 0, 2), u('b', 'anibal', 0, 3), u('c', 'wallace', 0, 4)], []);
    expect(fighter(c, 'p:c').maxHp).toBe(700 + 100);
  });

  it('Medieval acelera, Edad Moderna suma Tecnología y Guerrero suma ataque', () => {
    const c = createCombat(
      [u('a', 'wallace', 0, 1), u('b', 'isabel', 0, 2), u('c', 'musashi', 0, 3), u('d', 'yi', 0, 4), u('e', 'guan-yu', 0, 5)],
      [],
    );
    expect(attackSpeedOf(c, fighter(c, 'p:a'))).toBeCloseTo(0.65 * 1.1);
    expect(techOf(c, fighter(c, 'p:c'))).toBe(20 + 10);
    expect(attackOf(c, fighter(c, 'p:e'))).toBe(55 + 5);
  });

  it('copias repetidas del mismo personaje no suman dos veces', () => {
    const c = createCombat([u('a', 'wallace', 0, 2), u('b', 'wallace', 0, 3)], []);
    expect(armorOf(c, fighter(c, 'p:a'))).toBe(getUnit('wallace').baseStats.armor);
  });

  it('Sabio da Determinación por segundo, y Confucio no se suma con Solimán', () => {
    const c = createCombat([u('a', 'confucio', 0, 2), u('b', 'lutero', 0, 3), u('c', 'soliman', 1, 3)], []);
    // Lutero: Sabio (3 Sabios → +3), adyacente a Confucio y aliado de Solimán → solo +2.
    expect(resolvePerSecond(c, fighter(c, 'p:b'))).toBe(3 + 2);
  });
});

describe('habilidades', () => {
  it('Descartes destierra a 2 enemigos y vuelven a los 3 s', () => {
    const c = createCombat(
      [u('d', 'descartes', 3, 3)],
      [u('x', 'wallace', 0, 2), u('y', 'guan-yu', 0, 3), u('z', 'bandido', 0, 4)],
    );
    fighter(c, 'p:d').resolve = 60;
    stepCombat(c, never);
    const banished = c.fighters.filter((f) => isBanished(f, c.time));
    expect(banished).toHaveLength(2);
    run(c, 3.1);
    expect(c.fighters.filter((f) => f.alive && isBanished(f, c.time))).toHaveLength(0);
  });

  it('la Duda metódica anula la primera habilidad enemiga sobre Descartes', () => {
    const c = createCombat([u('a', 'descartes', 0, 3)], [u('b', 'descartes', 0, 3)]);
    fighter(c, 'e:b').resolve = 60;
    stepCombat(c, never);
    expect(c.events.some((e) => e.kind === 'nullified' && e.target === 'p:a')).toBe(true);
    expect(isBanished(fighter(c, 'p:a'), c.time)).toBe(false);
  });

  it('Isabel convierte al Oriental más cercano y su equipo pierde la sinergia', () => {
    const c = createCombat(
      [u('i', 'isabel', 3, 3)],
      [u('a', 'guan-yu', 0, 2), u('b', 'confucio', 0, 3), u('c', 'musashi', 0, 4)],
    );
    stepCombat(c, never);
    expect(c.traits.enemy.oriental).toBe(3);
    fighter(c, 'p:i').resolve = 110;
    stepCombat(c, never);
    expect(c.events.some((e) => e.kind === 'convert')).toBe(true);
    expect(c.traits.enemy.oriental).toBe(2);
    expect(c.traits.enemy.occidental).toBe(1);
  });

  it('Lutero silencia a los enemigos cercanos, pero a otro Lutero no', () => {
    const c = createCombat([u('l', 'lutero', 0, 3)], [u('a', 'lutero', 0, 3), u('b', 'confucio', 0, 4)]);
    run(c, 2); // se acercan
    fighter(c, 'p:l').resolve = 60;
    stepCombat(c, never);
    const silenced = c.events.filter((e) => e.kind === 'silence').map((e) => (e.kind === 'silence' ? e.target : ''));
    expect(silenced).not.toContain('e:a');
  });

  it('Gengis Kan invoca 2 jinetes que no cuentan para el resultado', () => {
    const c = createCombat([u('g', 'gengis', 0, 3)], [u('b', 'jefe-bandido', 0, 3)]);
    fighter(c, 'p:g').resolve = 70;
    stepCombat(c, never);
    expect(c.fighters.filter((f) => f.summon)).toHaveLength(2);
    simulateCombat(c, never);
    expect(combatResult(c).player.started).toBe(1);
  });

  it('Juana da escudo a los aliados cercanos', () => {
    const c = createCombat([u('j', 'juana', 0, 3), u('w', 'wallace', 0, 4)], [u('b', 'bandido', 0, 3)]);
    fighter(c, 'p:j').resolve = 80;
    stepCombat(c, never);
    expect(fighter(c, 'p:w').shields.length).toBe(1);
  });
});

describe('pasivas', () => {
  it('Aníbal arranca con 30 de Determinación en una columna lateral', () => {
    const c = createCombat([u('a', 'anibal', 0, 0), u('b', 'anibal', 0, 3)], []);
    expect(fighter(c, 'p:a').resolve).toBe(30);
    expect(fighter(c, 'p:b').resolve).toBe(0);
  });

  it('César da +10 de armadura a los aliados de su fila', () => {
    const c = createCombat([u('c', 'cesar', 1, 3), u('a', 'wallace', 1, 4), u('b', 'guan-yu', 0, 4)], []);
    expect(armorOf(c, fighter(c, 'p:a'))).toBe(40 + 10);
    expect(armorOf(c, fighter(c, 'p:b'))).toBe(30);
  });

  it('Juana al morir da 20 de Determinación a los aliados', () => {
    const c = createCombat([u('j', 'juana', 0, 3), u('w', 'wallace', 3, 0)], [u('b', 'jefe-bandido', 0, 3, 3)]);
    let martyr = false;
    let resolveBefore = 0;
    while (!c.over && !martyr) {
      resolveBefore = fighter(c, 'p:w').resolve;
      stepCombat(c, never);
      martyr = c.events.some((e) => e.kind === 'passive' && e.name === 'Mártir');
    }
    expect(martyr).toBe(true);
    expect(fighter(c, 'p:w').resolve).toBeGreaterThanOrEqual(Math.min(80, resolveBefore + 20));
  });
});
