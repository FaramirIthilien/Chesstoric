import { describe, expect, it } from 'vitest';
import { UNITS, getUnit } from '../src/core/data/units';
import {
  BENCH_SIZE,
  POOL_COPIES,
  REROLL_COST,
  SHOP_ODDS,
  SHOP_SIZE,
  STARTING_LOYALTY,
  XP_TO_NEXT,
  eternityLabel,
  rankLabel,
} from '../src/core/data/rules';
import { createGame } from '../src/core/game';
import { allUnits, canMoveUnit, moveUnit } from '../src/core/board';
import { copiesForRank } from '../src/core/pool';
import {
  addXp,
  buyUnit,
  buyXp,
  canBuyUnit,
  canBuyXp,
  canReroll,
  drawCard,
  pickCost,
  reroll,
  sellUnit,
} from '../src/core/shop';
import type { GameState, Random } from '../src/core/types';

/** Azar fijo: siempre devuelve el mismo valor. */
const fixed = (value: number): Random => () => value;

/** Azar reproducible (mulberry32), para secuencias largas. */
function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Partida con la tienda y la Lealtad que el test necesite. */
function gameWith(shop: (string | null)[], loyalty = 50): GameState {
  const game = createGame(fixed(0));
  // Las cartas de la tienda inicial vuelven al pool y las nuevas salen de él, como en el juego.
  const pool = { ...game.pool };
  for (const card of game.player.shop) if (card) pool[card] += 1;
  for (const card of shop) if (card) pool[card] -= 1;
  return { ...game, pool, player: { ...game.player, shop, loyalty } };
}

/** Compra la misma carta n veces (repone la tienda antes de cada compra). */
function buyTimes(state: GameState, defId: string, times: number): GameState {
  let s = state;
  for (let i = 0; i < times; i++) {
    s = { ...s, pool: { ...s.pool, [defId]: s.pool[defId] - 1 } };
    s = buyUnit({ ...s, player: { ...s.player, shop: [defId, null, null, null, null] } }, 0);
  }
  return s;
}

/** Copias totales de un personaje: pool + tienda + las que tiene el jugador. */
/** Copias de un personaje en el pool, en las dos tiendas y en las unidades de los dos jugadores. */
function totalCopies(state: GameState, defId: string): number {
  let total = state.pool[defId];
  for (const p of [state.player, state.rival]) {
    total += p.shop.filter((c) => c === defId).length;
    total += allUnits(p)
      .filter((u) => u.defId === defId)
      .reduce((sum, u) => sum + copiesForRank(u.rank), 0);
  }
  return total;
}

describe('reglas', () => {
  it('cada fila de probabilidades suma 100', () => {
    for (const row of SHOP_ODDS) expect(row.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('los rangos son Milicia, Soldado y Élite', () => {
    expect([1, 2, 3].map((r) => rankLabel(r as 1 | 2 | 3))).toEqual([
      'de Milicia',
      'Soldado',
      'de Élite',
    ]);
  });

  it('la Eternidad se muestra en números romanos', () => {
    expect(eternityLabel(3)).toBe('Eternidad III');
    expect(eternityLabel(8)).toBe('Eternidad VIII');
  });
});

describe('partida nueva', () => {
  it('arranca con 2 de Lealtad, Eternidad I, banca vacía y 5 cartas en la tienda', () => {
    const game = createGame(seeded(1));
    expect(game.player.loyalty).toBe(STARTING_LOYALTY);
    expect(game.player.eternity).toBe(1);
    expect(game.player.bench).toHaveLength(BENCH_SIZE);
    expect(game.player.bench.every((slot) => slot === null)).toBe(true);
    expect(game.player.shop).toHaveLength(SHOP_SIZE);
    expect(game.player.shop.every((card) => card !== null)).toBe(true);
  });

  it('las cartas de la tienda salen del pool', () => {
    const game = createGame(seeded(2));
    for (const unit of UNITS) expect(totalCopies(game, unit.id)).toBe(POOL_COPIES[unit.cost]);
  });
});

describe('tienda', () => {
  it('en Eternidad I solo aparecen personajes de costo 1', () => {
    const random = seeded(3);
    for (let i = 0; i < 200; i++) {
      const pool = createGame(random).pool;
      expect(getUnit(drawCard(pool, 1, random)!).cost).toBe(1);
    }
  });

  it('pickCost respeta los cortes de la tabla (Eternidad VIII = 20/30/30/15/5)', () => {
    expect(pickCost(8, fixed(0))).toBe(1);
    expect(pickCost(8, fixed(0.19))).toBe(1);
    expect(pickCost(8, fixed(0.2))).toBe(2);
    expect(pickCost(8, fixed(0.8))).toBe(4);
    expect(pickCost(8, fixed(0.96))).toBe(5);
    expect(pickCost(8, fixed(0.9999999))).toBe(5);
  });

  it('si no quedan copias del costo sorteado, busca uno más barato', () => {
    const pool = Object.fromEntries(UNITS.map((u) => [u.id, u.id === 'guan-yu' ? 1 : 0]));
    expect(drawCard(pool, 8, fixed(0.99))).toBe('guan-yu');
  });

  it('con el pool vacío no hay carta', () => {
    const pool = Object.fromEntries(UNITS.map((u) => [u.id, 0]));
    expect(drawCard(pool, 3, fixed(0.5))).toBeNull();
  });

  it('refrescar cuesta 2 de Lealtad y devuelve las cartas viejas al pool', () => {
    const start = createGame(seeded(4));
    const game = { ...start, player: { ...start.player, loyalty: 5 } };
    const after = reroll(game, seeded(5));
    expect(after.player.loyalty).toBe(5 - REROLL_COST);
    for (const unit of UNITS) expect(totalCopies(after, unit.id)).toBe(POOL_COPIES[unit.cost]);
  });

  it('un refresco gratis se usa antes que la Lealtad', () => {
    const game = createGame(seeded(6));
    const withFree = { ...game, player: { ...game.player, loyalty: 0, freeRerolls: 1 } };
    expect(canReroll(withFree)).toBeNull();
    const after = reroll(withFree, seeded(7));
    expect(after.player.freeRerolls).toBe(0);
    expect(after.player.loyalty).toBe(0);
  });

  it('sin Lealtad ni refrescos gratis no se puede refrescar', () => {
    const game = createGame(seeded(8));
    const broke = { ...game, player: { ...game.player, loyalty: 1 } };
    expect(canReroll(broke)).toBe('Refrescar cuesta 2 de Lealtad');
    expect(() => reroll(broke, seeded(9))).toThrow();
  });
});

describe('reclutar y vender', () => {
  it('reclutar cobra el costo y pone la unidad en el primer lugar libre de la banca', () => {
    const game = gameWith(['saladino', null, null, null, null], 5);
    const after = buyUnit(game, 0);
    expect(after.player.loyalty).toBe(2);
    expect(after.player.shop[0]).toBeNull();
    expect(after.player.bench[0]).toMatchObject({ defId: 'saladino', rank: 1, position: { bench: 0 } });
  });

  it('no se puede reclutar sin Lealtad suficiente', () => {
    const game = gameWith(['descartes', null, null, null, null], 4);
    expect(canBuyUnit(game, 0)).toBe('Reclutar a René Descartes cuesta 5 de Lealtad');
  });

  it('3 copias iguales se fusionan en una de Soldado (checkpoint de la Fase 3)', () => {
    const after = buyTimes(gameWith([null, null, null, null, null]), 'guan-yu', 3);
    const units = allUnits(after.player);
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({ defId: 'guan-yu', rank: 2, position: { bench: 0 } });
  });

  it('9 copias terminan en una de Élite (la fusión se encadena)', () => {
    const after = buyTimes(gameWith([null, null, null, null, null]), 'wallace', 9);
    const units = allUnits(after.player);
    expect(units).toHaveLength(1);
    expect(units[0].rank).toBe(3);
  });

  it('la fusión queda en el tablero si una de las copias estaba ahí', () => {
    let game = buyTimes(gameWith([null, null, null, null, null]), 'anibal', 2);
    game = moveUnit(game, game.player.bench[1]!.instanceId, { row: 2, col: 3 });
    const after = buyTimes(game, 'anibal', 1);
    expect(after.player.board).toHaveLength(1);
    expect(after.player.board[0]).toMatchObject({ rank: 2, position: { row: 2, col: 3 } });
    expect(after.player.bench.every((slot) => slot === null)).toBe(true);
  });

  it('con la banca llena solo se puede reclutar si la compra completa una fusión', () => {
    let game = gameWith([null, null, null, null, null], 100);
    game = buyTimes(game, 'isabel', 2);
    for (const id of ['guan-yu', 'anibal', 'wallace', 'juana', 'confucio', 'musashi', 'saladino']) {
      game = buyTimes(game, id, 1);
    }
    expect(game.player.bench.every((slot) => slot !== null)).toBe(true);

    const blocked = { ...game, player: { ...game.player, shop: ['yi', null, null, null, null] } };
    expect(canBuyUnit(blocked, 0)).toBe('La banca está llena');

    const after = buyTimes(game, 'isabel', 1);
    const isabels = allUnits(after.player).filter((u) => u.defId === 'isabel');
    expect(isabels).toEqual([expect.objectContaining({ rank: 2 })]);
  });

  it('vender da costo × rango y devuelve todas las copias al pool', () => {
    const game = buyTimes(gameWith([null, null, null, null, null], 10), 'confucio', 3);
    const merged = allUnits(game.player)[0];
    const after = sellUnit(game, merged.instanceId);
    expect(after.player.loyalty).toBe(game.player.loyalty + 2 * 2);
    expect(allUnits(after.player)).toHaveLength(0);
    expect(totalCopies(after, 'confucio')).toBe(POOL_COPIES[2]);
  });

  it('las copias se conservan después de muchas acciones al azar', () => {
    const random = seeded(42);
    const start = createGame(random);
    let game = { ...start, player: { ...start.player, loyalty: 500 } };
    for (let i = 0; i < 300; i++) {
      const r = random();
      if (r < 0.5) {
        const slot = Math.floor(random() * SHOP_SIZE);
        if (canBuyUnit(game, slot) === null) game = buyUnit(game, slot);
      } else if (r < 0.75) {
        const units = allUnits(game.player);
        if (units.length > 0) game = sellUnit(game, units[Math.floor(random() * units.length)].instanceId);
      } else if (canReroll(game) === null) {
        game = reroll(game, random);
      }
    }
    for (const unit of UNITS) expect(totalCopies(game, unit.id)).toBe(POOL_COPIES[unit.cost]);
  });
});

describe('Eternidad', () => {
  it('comprar XP cuesta 4 de Lealtad y da 4 de XP', () => {
    const game = gameWith([null, null, null, null, null], 10);
    const after = buyXp(game);
    expect(after.player.loyalty).toBe(6);
    // 4 de XP en Eternidad I: sube a II (necesita 2) y quedan 2 de 6 para III.
    expect(after.player.eternity).toBe(2);
    expect(after.player.xp).toBe(2);
  });

  it('la XP puede subir varias Eternidades de una vez', () => {
    const game = createGame(seeded(10));
    const total = XP_TO_NEXT[0] + XP_TO_NEXT[1] + XP_TO_NEXT[2];
    expect(addXp(game.player, total)).toMatchObject({ eternity: 4, xp: 0 });
  });

  it('en la Eternidad máxima no se compra XP', () => {
    const game = createGame(seeded(11));
    const top = { ...game, player: { ...game.player, eternity: 8, loyalty: 50 } };
    expect(canBuyXp(top)).toBe('Ya estás en la Eternidad máxima');
  });
});

describe('banca y tablero', () => {
  it('la cantidad de unidades en el tablero no puede superar la Eternidad', () => {
    let game = buyTimes(gameWith([null, null, null, null, null]), 'guan-yu', 1);
    game = buyTimes(game, 'anibal', 1);
    game = moveUnit(game, game.player.bench[0]!.instanceId, { row: 0, col: 0 });
    const second = game.player.bench[1]!.instanceId;
    expect(canMoveUnit(game, second, { row: 0, col: 1 })).toBe(
      'Con Eternidad 1 entran 1 unidades en el tablero',
    );
  });

  it('soltar una unidad sobre otra las intercambia, aunque el tablero esté lleno', () => {
    let game = buyTimes(gameWith([null, null, null, null, null]), 'guan-yu', 1);
    game = buyTimes(game, 'anibal', 1);
    game = moveUnit(game, game.player.bench[0]!.instanceId, { row: 0, col: 0 });
    game = moveUnit(game, game.player.bench[1]!.instanceId, { row: 0, col: 0 });
    expect(game.player.board).toEqual([expect.objectContaining({ defId: 'anibal' })]);
    expect(game.player.bench[1]).toMatchObject({ defId: 'guan-yu', position: { bench: 1 } });
  });

  it('una unidad puede volver del tablero a la banca', () => {
    let game = buyTimes(gameWith([null, null, null, null, null]), 'juana', 1);
    const id = game.player.bench[0]!.instanceId;
    game = moveUnit(game, id, { row: 3, col: 6 });
    game = moveUnit(game, id, { bench: 8 });
    expect(game.player.board).toHaveLength(0);
    expect(game.player.bench[8]).toMatchObject({ instanceId: id });
  });

  it('no se puede mover a un lugar fuera del tablero', () => {
    const game = buyTimes(gameWith([null, null, null, null, null]), 'juana', 1);
    expect(canMoveUnit(game, game.player.bench[0]!.instanceId, { row: 4, col: 0 })).toBe(
      'Ese lugar no existe',
    );
  });
});
