import type { Cost, GameState, PlayerState, Pool, Random, UnitInstance } from './types';
import { UNITS, getUnit } from './data/units';
import {
  MAX_ETERNITY,
  REROLL_COST,
  SHOP_ODDS,
  SHOP_SIZE,
  XP_BUY_AMOUNT,
  XP_BUY_COST,
  XP_TO_NEXT,
} from './data/rules';
import { copiesForStars, returnToPool, takeFromPool } from './pool';
import { TEMP_BENCH, allUnits, firstFreeBenchSlot, findUnit, mergeUnits, withUnits } from './board';

// Tienda: tirar cartas, reclutar, vender, refrescar y comprar XP de Eternidad.
// Cada acción tiene un can…() que devuelve el motivo en español (o null si se puede) y la acción,
// que tira un Error si se la llama sin poder. La UI pregunta primero y muestra el motivo.

const COSTS: readonly Cost[] = [1, 2, 3, 4, 5];

/** Sortea un costo según las probabilidades de la Eternidad. */
export function pickCost(eternity: number, random: Random): Cost {
  const odds = SHOP_ODDS[Math.min(Math.max(eternity, 1), MAX_ETERNITY) - 1];
  let roll = random() * 100;
  for (const cost of COSTS) {
    roll -= odds[cost - 1];
    if (roll < 0) return cost;
  }
  // Por redondeo, roll puede quedar justo en 100: devolvemos el costo más alto posible.
  return COSTS.filter((c) => odds[c - 1] > 0).at(-1)!;
}

/**
 * Sortea una carta: primero el costo y después un personaje de ese costo, con más chances
 * para los que tienen más copias en el pool. Si no queda ninguno de ese costo, prueba con los
 * más baratos. Devuelve null si el pool está vacío.
 */
export function drawCard(pool: Pool, eternity: number, random: Random): string | null {
  const rolled = pickCost(eternity, random);
  for (let cost = rolled; cost >= 1; cost--) {
    const candidates = UNITS.filter((u) => u.cost === cost && (pool[u.id] ?? 0) > 0);
    const total = candidates.reduce((sum, u) => sum + pool[u.id], 0);
    if (total === 0) continue;
    let roll = random() * total;
    for (const unit of candidates) {
      roll -= pool[unit.id];
      if (roll < 0) return unit.id;
    }
    return candidates.at(-1)!.id;
  }
  return null;
}

/**
 * Devuelve al pool las cartas que quedaron en la tienda y saca 5 nuevas.
 * No cobra nada: es lo que pasa al empezar cada ronda. Refrescar pagando es reroll().
 */
export function rollShop(state: GameState, random: Random): GameState {
  let pool = state.pool;
  for (const card of state.player.shop) if (card) pool = returnToPool(pool, card);
  const shop: (string | null)[] = [];
  for (let i = 0; i < SHOP_SIZE; i++) {
    const card = drawCard(pool, state.player.eternity, random);
    if (card) pool = takeFromPool(pool, card);
    shop.push(card);
  }
  return { ...state, pool, player: { ...state.player, shop } };
}

export function canReroll(state: GameState): string | null {
  const { loyalty, freeRerolls } = state.player;
  if (freeRerolls > 0 || loyalty >= REROLL_COST) return null;
  return `Refrescar cuesta ${REROLL_COST} de Lealtad`;
}

/** Refresca la tienda. Usa primero un refresco gratis si hay; si no, cobra Lealtad. */
export function reroll(state: GameState, random: Random): GameState {
  const reason = canReroll(state);
  if (reason) throw new Error(reason);
  const p = state.player;
  const player: PlayerState =
    p.freeRerolls > 0
      ? { ...p, freeRerolls: p.freeRerolls - 1 }
      : { ...p, loyalty: p.loyalty - REROLL_COST };
  return rollShop({ ...state, player }, random);
}

/** ¿Comprar esta carta completaría una fusión? (tengo 2 copias de 1 estrella). */
function completesMerge(player: PlayerState, defId: string): boolean {
  return allUnits(player).filter((u) => u.defId === defId && u.stars === 1).length >= 2;
}

export function canBuyUnit(state: GameState, slot: number): string | null {
  const player = state.player;
  const defId = player.shop[slot];
  if (!defId) return 'No hay carta en ese lugar';
  const unit = getUnit(defId);
  if (player.loyalty < unit.cost) return `Reclutar a ${unit.name} cuesta ${unit.cost} de Lealtad`;
  if (firstFreeBenchSlot(player) === null && !completesMerge(player, defId)) {
    return 'La banca está llena';
  }
  return null;
}

/**
 * Recluta la carta de la tienda: la pone en el primer lugar libre de la banca y fusiona si hay
 * 3 iguales. Con la banca llena solo se puede si la compra completa una fusión.
 */
export function buyUnit(state: GameState, slot: number): GameState {
  const reason = canBuyUnit(state, slot);
  if (reason) throw new Error(reason);
  const p = state.player;
  const defId = p.shop[slot]!;
  const freeSlot = firstFreeBenchSlot(p);
  const bought: UnitInstance = {
    instanceId: `u${state.nextInstanceId}`,
    defId,
    stars: 1,
    position: { bench: freeSlot ?? TEMP_BENCH },
  };
  const shop = p.shop.map((card, i) => (i === slot ? null : card));
  let player: PlayerState = { ...p, loyalty: p.loyalty - getUnit(defId).cost, shop };
  player =
    freeSlot === null
      ? mergeUnits(player, bought)
      : mergeUnits(withUnits(player, [...allUnits(player), bought]));
  return { ...state, player, nextInstanceId: state.nextInstanceId + 1 };
}

/** Lealtad que devuelve vender una unidad: costo × estrellas. */
export function sellValue(unit: UnitInstance): number {
  return getUnit(unit.defId).cost * unit.stars;
}

export function canSellUnit(state: GameState, instanceId: string): string | null {
  return findUnit(state.player, instanceId) ? null : 'Esa unidad no es tuya';
}

/** Vende una unidad: da Lealtad y devuelve sus copias al pool. */
export function sellUnit(state: GameState, instanceId: string): GameState {
  const reason = canSellUnit(state, instanceId);
  if (reason) throw new Error(reason);
  const p = state.player;
  const unit = findUnit(p, instanceId)!;
  const units = allUnits(p).filter((u) => u.instanceId !== instanceId);
  const player = withUnits({ ...p, loyalty: p.loyalty + sellValue(unit) }, units);
  const pool = returnToPool(state.pool, unit.defId, copiesForStars(unit.stars));
  return { ...state, pool, player };
}

/** XP que falta para la próxima Eternidad, o null si ya está en la máxima. */
export function xpToNext(eternity: number): number | null {
  return eternity >= MAX_ETERNITY ? null : XP_TO_NEXT[eternity - 1];
}

/** Suma XP y sube de Eternidad las veces que haga falta. En la máxima, la XP queda en 0. */
export function addXp(player: PlayerState, amount: number): PlayerState {
  let { eternity, xp } = player;
  xp += amount;
  for (let need = xpToNext(eternity); need !== null && xp >= need; need = xpToNext(eternity)) {
    xp -= need;
    eternity += 1;
  }
  if (eternity >= MAX_ETERNITY) xp = 0;
  return { ...player, eternity, xp };
}

export function canBuyXp(state: GameState): string | null {
  const player = state.player;
  if (player.eternity >= MAX_ETERNITY) return 'Ya estás en la Eternidad máxima';
  if (player.loyalty < XP_BUY_COST) return `Subir de Eternidad cuesta ${XP_BUY_COST} de Lealtad`;
  return null;
}

/** Paga Lealtad por XP de Eternidad. */
export function buyXp(state: GameState): GameState {
  const reason = canBuyXp(state);
  if (reason) throw new Error(reason);
  const p = state.player;
  return { ...state, player: addXp({ ...p, loyalty: p.loyalty - XP_BUY_COST }, XP_BUY_AMOUNT) };
}
