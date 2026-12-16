import type { GameState, PlayerState, Position, UnitInstance } from './types';
import { BENCH_SIZE, BOARD_COLS, BOARD_ROWS } from './data/rules';
import { arenaFor, terrainAt } from './data/arenas';

// Banca, tablero y fusión de rangos. Todas las funciones devuelven estado nuevo.

/** Banca temporal para una unidad recién comprada con la banca llena (se fusiona enseguida). */
export const TEMP_BENCH = -1;

export function isBench(pos: Position): pos is { bench: number } {
  return 'bench' in pos;
}

export function samePosition(a: Position, b: Position): boolean {
  if (isBench(a) || isBench(b)) return isBench(a) && isBench(b) && a.bench === b.bench;
  return a.row === b.row && a.col === b.col;
}

export function isValidPosition(pos: Position): boolean {
  if (isBench(pos)) return Number.isInteger(pos.bench) && pos.bench >= 0 && pos.bench < BENCH_SIZE;
  return (
    Number.isInteger(pos.row) &&
    Number.isInteger(pos.col) &&
    pos.row >= 0 &&
    pos.row < BOARD_ROWS &&
    pos.col >= 0 &&
    pos.col < BOARD_COLS
  );
}

/** Todas las unidades del jugador, banca y tablero juntos. */
export function allUnits(player: PlayerState): UnitInstance[] {
  return [...player.board, ...player.bench.filter((u): u is UnitInstance => u !== null)];
}

export function findUnit(player: PlayerState, instanceId: string): UnitInstance | null {
  return allUnits(player).find((u) => u.instanceId === instanceId) ?? null;
}

export function unitAt(player: PlayerState, pos: Position): UnitInstance | null {
  return allUnits(player).find((u) => samePosition(u.position, pos)) ?? null;
}

export function firstFreeBenchSlot(player: PlayerState): number | null {
  const index = player.bench.findIndex((slot) => slot === null);
  return index === -1 ? null : index;
}

/** Reconstruye banca y tablero a partir de la posición de cada unidad. */
export function withUnits(player: PlayerState, units: readonly UnitInstance[]): PlayerState {
  const bench: (UnitInstance | null)[] = Array.from({ length: BENCH_SIZE }, () => null);
  const board: UnitInstance[] = [];
  for (const unit of units) {
    if (isBench(unit.position)) {
      if (unit.position.bench >= 0) bench[unit.position.bench] = unit;
    } else {
      board.push(unit);
    }
  }
  return { ...player, bench, board };
}

/** Motivo por el que no se puede mover la unidad, o null si se puede. */
export function canMoveUnit(state: GameState, instanceId: string, to: Position): string | null {
  const player = state.player;
  const unit = findUnit(player, instanceId);
  if (!unit) return 'Esa unidad no es tuya';
  if (!isValidPosition(to)) return 'Ese lugar no existe';
  const occupant = unitAt(player, to);
  const entersBoard = isBench(unit.position) && !isBench(to);
  if (entersBoard && !occupant && player.board.length >= player.eternity) {
    return `Con Eternidad ${player.eternity} entran ${player.eternity} unidades en el tablero`;
  }
  if (!isBench(to)) {
    const terrain = terrainAt(arenaFor(state), BOARD_ROWS + to.row, to.col);
    if (!terrain.walkable) return `Ahí hay ${terrain.name.toLowerCase()}: en esta batalla no se puede ubicar`;
  }
  return null;
}

/**
 * Mueve una unidad entre banca y tablero. Si el destino está ocupado, las dos se intercambian
 * (así un intercambio nunca cambia cuántas unidades hay en el tablero).
 */
export function moveUnit(state: GameState, instanceId: string, to: Position): GameState {
  const reason = canMoveUnit(state, instanceId, to);
  if (reason) throw new Error(reason);
  const player = state.player;
  const unit = findUnit(player, instanceId)!;
  if (samePosition(unit.position, to)) return state;
  const occupant = unitAt(player, to);
  const units = allUnits(player).map((u) => {
    if (u.instanceId === unit.instanceId) return { ...u, position: to };
    if (occupant && u.instanceId === occupant.instanceId) return { ...u, position: unit.position };
    return u;
  });
  return { ...state, player: withUnits(player, units) };
}

/**
 * Junta 3 copias iguales (mismo personaje y mismo rango) en 1 del rango siguiente.
 * Se repite mientras haya algo para fusionar: tres Soldados terminan en una unidad de Élite.
 * La unidad fusionada queda donde estaba la primera copia del tablero, o la de la banca más a la
 * izquierda, y conserva su instanceId.
 * `incoming` es una unidad recién comprada que todavía no tiene lugar (banca llena, posición
 * TEMP_BENCH): siempre forma parte de una fusión, así que nunca queda en el estado.
 */
export function mergeUnits(player: PlayerState, incoming: UnitInstance | null = null): PlayerState {
  let units = incoming ? [...allUnits(player), incoming] : allUnits(player);
  for (;;) {
    const group = findMergeGroup(units);
    if (!group) return withUnits(player, units);
    const [keep, ...gone] = group;
    const goneIds = new Set(gone.map((u) => u.instanceId));
    units = units
      .filter((u) => !goneIds.has(u.instanceId))
      .map((u) =>
        u.instanceId === keep.instanceId ? { ...u, rank: (u.rank + 1) as 2 | 3 } : u,
      );
  }
}

function findMergeGroup(units: readonly UnitInstance[]): UnitInstance[] | null {
  const groups = new Map<string, UnitInstance[]>();
  for (const unit of units) {
    if (unit.rank === 3) continue;
    const key = `${unit.defId}:${unit.rank}`;
    groups.set(key, [...(groups.get(key) ?? []), unit]);
  }
  for (const group of groups.values()) {
    if (group.length >= 3) return [...group].sort(byMergePriority).slice(0, 3);
  }
  return null;
}

/** Primero las del tablero, después la banca de izquierda a derecha, y la temporal al final. */
function byMergePriority(a: UnitInstance, b: UnitInstance): number {
  return rank(a) - rank(b);
}

function rank(unit: UnitInstance): number {
  const pos = unit.position;
  if (!isBench(pos)) return pos.row * BOARD_COLS + pos.col;
  if (pos.bench === TEMP_BENCH) return 10_000;
  return 1_000 + pos.bench;
}
