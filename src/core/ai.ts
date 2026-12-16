import type { GameState, PlayerState, Random, UnitInstance } from './types';
import { getUnit } from './data/units';
import { BOARD_COLS, MAX_ETERNITY, REROLL_COST, XP_BUY_COST, gloryToLoyalty } from './data/rules';
import { allUnits, withUnits } from './board';
import { buyUnit, buyXp, canBuyUnit, canBuyXp, canReroll, reroll, sellUnit } from './shop';
import { withSide } from './game';
import { countTraits } from './synergies';
import { arenaFor, isPlaceable } from './arena';
import type { ArenaDefinition } from './data/arenas';

// IA rival (Fase 6). Juega con las mismas reglas y funciones que el jugador: tienda, banca,
// Eternidad y Gloria. Es simple a propósito: junta copias para subir de rango, prefiere
// personajes que comparten rasgos con su equipo y sube de Eternidad según la ronda.

/** Eternidad a la que apunta la IA en cada ronda. */
export function targetEternity(round: number): number {
  if (round < 3) return 1;
  if (round < 4) return 3;
  if (round < 6) return 4;
  if (round < 9) return 5;
  if (round < 12) return 6;
  if (round < 15) return 7;
  return MAX_ETERNITY;
}

/** Cuánto le interesa una carta: copias que ya tiene, rasgos compartidos y costo. */
export function cardScore(player: PlayerState, defId: string): number {
  const def = getUnit(defId);
  const owned = allUnits(player).filter((u) => u.defId === defId);
  const sameRank1 = owned.filter((u) => u.rank === 1).length;
  const boardDefs = player.board.map((u) => getUnit(u.defId));
  const shared = boardDefs.filter(
    (d) => d.id !== defId && (d.era === def.era || d.origin === def.origin || d.roles.some((r) => def.roles.includes(r))),
  ).length;
  return sameRank1 * 4 + (owned.length > 0 ? 2 : 0) + Math.min(shared, 4) * 0.75 + def.cost * 0.5;
}

/** Valor de una unidad para decidir quién entra al tablero y a quién vender. */
function unitValue(unit: UnitInstance): number {
  return getUnit(unit.defId).cost * 3 ** (unit.rank - 1);
}

/** La IA termina su planificación: cobra Gloria, sube de Eternidad, recluta, vende y ubica. */
export function planRival(state: GameState, random: Random): GameState {
  if (state.winner) return state;
  return withSide(state, 'rival', (s) => planTurn(s, random, 'rival'));
}

/** Planificación completa para `state.player` (sirve para cualquier jugador controlado por la IA). */
export function planTurn(state: GameState, random: Random, side: 'player' | 'rival' = 'player'): GameState {
  let s = state;
  const p = () => s.player;

  // Gloria: cobra en cuanto da bonus (3 o más) o si la vida está baja.
  if (p().glory >= 3 || (p().glory > 0 && p().hp <= 40)) {
    s = { ...s, player: { ...p(), loyalty: p().loyalty + gloryToLoyalty(p().glory), glory: 0 } };
  }

  // Eternidad: compra XP mientras esté atrasada y le quede Lealtad para reclutar.
  while (p().eternity < targetEternity(s.round) && canBuyXp(s) === null && p().loyalty >= XP_BUY_COST + 2) {
    s = buyXp(s);
  }

  // Reclutar, y refrescar con lo que sobre (primero los refrescos gratis).
  let rerolls = 0;
  for (let guard = 0; guard < 40; guard++) {
    s = buyGoodCards(s);
    const spare = p().freeRerolls > 0 || (s.round >= 5 && p().loyalty >= REROLL_COST + 6 && rerolls < 3);
    if (!spare || canReroll(s) !== null) break;
    s = reroll(s, random);
    rerolls += 1;
  }

  s = { ...s, player: arrange(p(), arenaFor(s), side) };
  return s;
}

function buyGoodCards(state: GameState): GameState {
  let s = state;
  for (;;) {
    const player = s.player;
    const units = allUnits(player).length;
    const options = player.shop
      .map((defId, slot) => ({ defId, slot }))
      .filter((o): o is { defId: string; slot: number } => o.defId !== null && canBuyUnit(s, o.slot) === null)
      .map((o) => ({ ...o, score: cardScore(player, o.defId) }))
      .sort((a, b) => b.score - a.score);
    const best = options[0];
    if (!best) return s;
    const needBodies = units < player.eternity;
    if (!needBodies && best.score < 4.5) return s;
    if (allUnits(player).length >= player.eternity + 6 && best.score < 6) return s;
    s = makeRoom(s, best.defId);
    if (canBuyUnit(s, best.slot) !== null) return s;
    s = buyUnit(s, best.slot);
  }
}

/** Con la banca llena, vende la unidad de banca menos valiosa que no forme pareja. */
function makeRoom(state: GameState, incoming: string): GameState {
  const player = state.player;
  if (player.bench.some((u) => u === null)) return state;
  const counts = new Map<string, number>();
  for (const u of allUnits(player)) counts.set(`${u.defId}:${u.rank}`, (counts.get(`${u.defId}:${u.rank}`) ?? 0) + 1);
  const candidates = player.bench
    .filter((u): u is UnitInstance => u !== null && u.defId !== incoming)
    .sort((a, b) => {
      const pairA = (counts.get(`${a.defId}:${a.rank}`) ?? 0) >= 2 ? 10 : 0;
      const pairB = (counts.get(`${b.defId}:${b.rank}`) ?? 0) >= 2 ? 10 : 0;
      return unitValue(a) + pairA - (unitValue(b) + pairB);
    });
  return candidates[0] ? sellUnit(state, candidates[0].instanceId) : state;
}

/** Columnas en orden de preferencia: del centro hacia los costados. */
const COLUMN_ORDER = [3, 2, 4, 1, 5, 0, 6].filter((c) => c < BOARD_COLS);

/**
 * Elige las mejores unidades para el tablero (una por personaje primero, por las sinergias)
 * y las ubica por alcance: cuerpo a cuerpo adelante (fila 0), alcance 2 en la fila 1 y
 * alcance 3 atrás (fila 3).
 */
export function arrange(player: PlayerState, arena?: ArenaDefinition, side: 'player' | 'rival' = 'player'): PlayerState {
  const ok = (row: number, col: number) => !arena || isPlaceable(arena, side, row, col);
  const units = allUnits(player).sort((a, b) => unitValue(b) - unitValue(a) || a.instanceId.localeCompare(b.instanceId));
  const chosen: UnitInstance[] = [];
  const seen = new Set<string>();
  for (const u of units) {
    if (chosen.length >= player.eternity) break;
    if (seen.has(u.defId)) continue;
    seen.add(u.defId);
    chosen.push(u);
  }
  for (const u of units) {
    if (chosen.length >= player.eternity) break;
    if (!chosen.includes(u)) chosen.push(u);
  }
  const rowFor = (u: UnitInstance) => {
    const range = getUnit(u.defId).baseStats.range;
    return range <= 1 ? 0 : range === 2 ? 1 : 3;
  };
  const taken = new Set<string>();
  const placed = chosen.map((u) => {
    // Busca su fila preferida; si está llena o es agua u obstáculo, prueba las de atrás.
    const preferred = rowFor(u);
    for (let i = 0; i < 4; i++) {
      const row = (preferred + i) % 4;
      const col = COLUMN_ORDER.find((c) => !taken.has(`${row}:${c}`) && ok(row, c));
      if (col !== undefined) {
        taken.add(`${row}:${col}`);
        return { ...u, position: { row, col } };
      }
    }
    return { ...u, position: { row: preferred, col: COLUMN_ORDER[0] } };
  });
  const benchUnits = units.filter((u) => !chosen.includes(u));
  const bench = benchUnits.map((u, i) => ({ ...u, position: { bench: i } }));
  return withUnits(player, [...placed, ...bench]);
}

/** Rasgos del tablero de la IA (para mostrar o depurar). */
export function boardTraits(player: PlayerState) {
  return countTraits(player.board.map((u) => getUnit(u.defId)));
}
