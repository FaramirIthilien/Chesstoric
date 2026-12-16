import type { PlayerState, Random, UnitInstance } from './types';
import { BATTLES, terrainAt, type ArenaDefinition } from './data/arenas';
import { BOARD_COLS, BOARD_ROWS } from './data/rules';

export { arenaFor, arenaIdFor } from './data/arenas';
import { isBench, withUnits, allUnits } from './board';

// Qué arena toca en cada ronda y qué casillas del tablero del jugador se pueden usar en ella.

/** Orden de las 10 batallas para una partida nueva (se barajan una vez). */
export function shuffleArenas(random: Random): string[] {
  const ids = BATTLES.map((a) => a.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** Fila de la arena para una fila del tablero de un lado (el jugador abajo, el rival arriba y girado). */
export function arenaCell(side: 'player' | 'rival', row: number, col: number): { row: number; col: number } {
  return side === 'player'
    ? { row: BOARD_ROWS + row, col }
    : { row: BOARD_ROWS - 1 - row, col: BOARD_COLS - 1 - col };
}

/** ¿Se puede ubicar una unidad en esta casilla del tablero de un lado? */
export function isPlaceable(arena: ArenaDefinition, side: 'player' | 'rival', row: number, col: number): boolean {
  const cell = arenaCell(side, row, col);
  return terrainAt(arena, cell.row, cell.col).walkable;
}

/**
 * Saca del agua y de los obstáculos a las unidades del tablero cuando cambia la arena: cada una va
 * a la casilla libre más cercana de su lado. Si no hay lugar, vuelve a la banca (o queda donde
 * está si la banca está llena; el combate la reubica igual).
 */
export function fitBoardToArena(player: PlayerState, arena: ArenaDefinition, side: 'player' | 'rival'): PlayerState {
  const units = allUnits(player);
  const taken = new Set(player.board.map((u) => key(u)));
  let changed = false;
  const moved = units.map((u): UnitInstance => {
    if (isBench(u.position) || isPlaceable(arena, side, u.position.row, u.position.col)) return u;
    const free = nearestPlaceable(arena, side, u.position, taken);
    taken.delete(key(u));
    changed = true;
    if (free) {
      taken.add(`${free.row}:${free.col}`);
      return { ...u, position: free };
    }
    const slot = player.bench.findIndex((b) => b === null);
    return slot >= 0 ? { ...u, position: { bench: slot } } : u;
  });
  return changed ? withUnits(player, moved) : player;
}

function key(u: UnitInstance): string {
  return isBench(u.position) ? `b${u.position.bench}` : `${u.position.row}:${u.position.col}`;
}

function nearestPlaceable(
  arena: ArenaDefinition,
  side: 'player' | 'rival',
  from: { row: number; col: number },
  taken: Set<string>,
): { row: number; col: number } | null {
  let best: { row: number; col: number } | null = null;
  let bestD = Infinity;
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      if (taken.has(`${row}:${col}`) || !isPlaceable(arena, side, row, col)) continue;
      const d = Math.max(Math.abs(row - from.row), Math.abs(col - from.col)) * 10 + Math.abs(row - from.row);
      if (d < bestD) {
        best = { row, col };
        bestD = d;
      }
    }
  }
  return best;
}
