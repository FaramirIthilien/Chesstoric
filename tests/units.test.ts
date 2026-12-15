import { describe, expect, it } from 'vitest';
import { RANK_MULTIPLIER, UNITS, getUnit } from '../src/core/data/units';
import { TECH_BY_ERA, TRAITS } from '../src/core/data/traits';
import { activeTier, countTraits } from '../src/core/synergies';
import type { Cost, Era, Role } from '../src/core/types';

// Estos tests protegen el balance del elenco definido en docs/DISENO.md.
// Si cambiás un personaje a propósito, actualizá el número esperado acá también.

const count = <T>(items: readonly T[], value: T) => items.filter((x) => x === value).length;

describe('elenco', () => {
  it('tiene 15 personajes con ids únicos', () => {
    expect(UNITS.length).toBe(15);
    expect(new Set(UNITS.map((u) => u.id)).size).toBe(15);
  });

  it('tiene 5 personajes por era', () => {
    const eras = UNITS.map((u) => u.era);
    for (const era of ['antiguedad', 'medieval', 'moderna'] as Era[]) {
      expect(count(eras, era)).toBe(5);
    }
  });

  it('cada personaje tiene dos roles distintos', () => {
    for (const unit of UNITS) {
      expect(unit.roles[0]).not.toBe(unit.roles[1]);
    }
  });

  it('reparte los roles como en el diseño (Héroe 8, Sabio 8, Guerrero 7, Genio 7)', () => {
    const roles = UNITS.flatMap((u) => u.roles);
    const expected: Record<Role, number> = { heroe: 8, sabio: 8, guerrero: 7, genio: 7 };
    for (const role of Object.keys(expected) as Role[]) {
      expect(count(roles, role)).toBe(expected[role]);
    }
  });

  it('usa las 6 combinaciones de dos roles', () => {
    const pairs = new Set(UNITS.map((u) => [...u.roles].sort().join('+')));
    expect(pairs.size).toBe(6);
  });

  it('respeta la distribución por costo 4 / 3 / 3 / 3 / 2', () => {
    const costs = UNITS.map((u) => u.cost);
    const expected: Record<Cost, number> = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 };
    for (const cost of [1, 2, 3, 4, 5] as Cost[]) {
      expect(count(costs, cost)).toBe(expected[cost]);
    }
  });

  it('tiene un personaje de costo 5 de cada origen', () => {
    const origins = UNITS.filter((u) => u.cost === 5).map((u) => u.origin);
    expect(origins.sort()).toEqual(['occidental', 'oriental']);
  });

  it('tiene stats válidos en todos los personajes', () => {
    for (const { baseStats: st } of UNITS) {
      expect(st.maxHp).toBeGreaterThan(0);
      expect(st.attack).toBeGreaterThan(0);
      expect(st.attackSpeed).toBeGreaterThan(0);
      expect(st.range).toBeGreaterThanOrEqual(1);
      expect(st.armor).toBeGreaterThanOrEqual(0);
      expect(st.maxResolve).toBeGreaterThan(st.startResolve);
    }
  });

  it('todas las pasivas y habilidades tienen id único', () => {
    expect(new Set(UNITS.map((u) => u.passive.id)).size).toBe(15);
    expect(new Set(UNITS.map((u) => u.ability.id)).size).toBe(15);
  });

  it('getUnit encuentra personajes y falla con ids desconocidos', () => {
    expect(getUnit('descartes').name).toBe('René Descartes');
    expect(() => getUnit('napoleon')).toThrow();
  });
});

describe('sinergias', () => {
  const all = countTraits(UNITS);

  it('cada origen suma 9 contando a los Míticos', () => {
    expect(all.oriental).toBe(9);
    expect(all.occidental).toBe(9);
  });

  it('el umbral más alto de cada rasgo se puede alcanzar con el elenco', () => {
    for (const trait of TRAITS) {
      const top = trait.tiers[trait.tiers.length - 1];
      expect(all[trait.id], trait.name).toBeGreaterThanOrEqual(top.count);
    }
  });

  it('los umbrales de cada rasgo van de menor a mayor', () => {
    for (const trait of TRAITS) {
      const counts = trait.tiers.map((t) => t.count);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
    }
  });

  it('cuenta personajes distintos: copias repetidas no suman dos veces', () => {
    const wallace = getUnit('wallace');
    const counts = countTraits([wallace, wallace, wallace]);
    expect(counts.heroe).toBe(1);
    expect(counts.guerrero).toBe(1);
  });

  it('un personaje suma a sus dos roles y un Mítico a los dos orígenes', () => {
    const counts = countTraits([getUnit('cesar')]);
    expect(counts.genio).toBe(1);
    expect(counts.guerrero).toBe(1);
    expect(counts.oriental).toBe(1);
    expect(counts.occidental).toBe(1);
  });

  it('activeTier devuelve el nivel correcto', () => {
    expect(activeTier('heroe', 1)).toBeNull();
    expect(activeTier('heroe', 2)?.value).toBe(10);
    expect(activeTier('heroe', 5)?.value).toBe(25);
    expect(activeTier('heroe', 6)?.value).toBe(45);
  });
});

describe('constantes', () => {
  it('la Tecnología sube con la era', () => {
    expect(TECH_BY_ERA.antiguedad).toBeLessThan(TECH_BY_ERA.medieval);
    expect(TECH_BY_ERA.medieval).toBeLessThan(TECH_BY_ERA.moderna);
  });

  it('los rangos escalan 1 / 1.8 / 3.2 (Milicia, Soldado, Élite)', () => {
    expect(RANK_MULTIPLIER).toEqual({ 1: 1, 2: 1.8, 3: 3.2 });
  });
});
