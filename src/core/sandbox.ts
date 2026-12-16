import type { Random, Rank } from './types';
import { BOARD_COLS, BOARD_ROWS } from './data/rules';
import { combatResult, createCombat, simulateCombat, toArena, type ArmyUnit, type Cell, type Combat, type Side } from './combat';
import { DEFAULT_ARENA, getArena, terrainAt } from './data/arenas';

// Simulador de combate: armás los dos lados a mano (cualquier personaje, bandido y rango) y
// los hacés pelear, una vez para mirarlo o muchas para sacar estadísticas de balance.
// No toca la partida: no hay tienda, Lealtad, pool ni límite de Eternidad.

export interface Sandbox {
  player: ArmyUnit[];
  enemy: ArmyUnit[];
  nextId: number;
  /** Arena del combate (id). */
  arena: string;
}

export function createSandbox(arena: string = DEFAULT_ARENA): Sandbox {
  return { player: [], enemy: [], nextId: 1, arena };
}

/** Cambia la arena; las unidades que quedan sobre agua u obstáculos se sacan. */
export function setArena(sandbox: Sandbox, arena: string): Sandbox {
  const a = getArena(arena);
  const keep = (side: Side) => (u: ArmyUnit) => {
    if (!('row' in u.position)) return false;
    const cell = toArena(side, u.position);
    return terrainAt(a, cell.row, cell.col).walkable;
  };
  return { ...sandbox, arena, player: sandbox.player.filter(keep('player')), enemy: sandbox.enemy.filter(keep('enemy')) };
}

/** Lado y casilla de su tablero (fila 0 = adelante) para una casilla de la arena. */
export function fromArena(cell: Cell): { side: Side; row: number; col: number } {
  if (cell.row >= BOARD_ROWS) return { side: 'player', row: cell.row - BOARD_ROWS, col: cell.col };
  return { side: 'enemy', row: BOARD_ROWS - 1 - cell.row, col: BOARD_COLS - 1 - cell.col };
}

function at(units: readonly ArmyUnit[], row: number, col: number): ArmyUnit | null {
  return units.find((u) => 'row' in u.position && u.position.row === row && u.position.col === col) ?? null;
}

/** La unidad en una casilla de la arena, o null. */
export function unitAtArena(sandbox: Sandbox, cell: Cell): ArmyUnit | null {
  const { side, row, col } = fromArena(cell);
  return at(sandbox[side], row, col);
}

/** Pone una unidad en una casilla de la arena (reemplaza a la que haya). En agua u obstáculos, no. */
export function placeUnit(sandbox: Sandbox, cell: Cell, defId: string, rank: Rank): Sandbox {
  if (!terrainAt(getArena(sandbox.arena), cell.row, cell.col).walkable) return sandbox;
  const { side, row, col } = fromArena(cell);
  const unit: ArmyUnit = { instanceId: `s${sandbox.nextId}`, defId, rank, position: { row, col } };
  const kept = sandbox[side].filter((u) => u !== at(sandbox[side], row, col));
  return { ...sandbox, [side]: [...kept, unit], nextId: sandbox.nextId + 1 };
}

/** Saca la unidad de una casilla de la arena. */
export function removeUnit(sandbox: Sandbox, cell: Cell): Sandbox {
  const { side, row, col } = fromArena(cell);
  const target = at(sandbox[side], row, col);
  return { ...sandbox, [side]: sandbox[side].filter((u) => u !== target) };
}

/** Reemplaza un lado entero (por ejemplo, con el tablero de la partida). */
export function setSide(sandbox: Sandbox, side: Side, units: readonly ArmyUnit[]): Sandbox {
  let nextId = sandbox.nextId;
  const copy = units
    .filter((u) => 'row' in u.position)
    .map((u) => ({ ...u, instanceId: `s${nextId++}`, position: { ...u.position } }));
  return { ...sandbox, [side]: copy, nextId };
}

/** Intercambia los lados: tu ejército pasa arriba y el rival abajo. */
export function swapSides(sandbox: Sandbox): Sandbox {
  return { ...sandbox, player: sandbox.enemy, enemy: sandbox.player };
}

export function sandboxCombat(sandbox: Sandbox): Combat {
  return createCombat(sandbox.player, sandbox.enemy, sandbox.arena);
}

export interface BatchStats {
  runs: number;
  wins: number;
  losses: number;
  draws: number;
  /** Duración promedio en segundos. */
  avgTime: number;
  /** Sobrevivientes promedio de tu lado cuando ganás, y del rival cuando pierde. */
  avgSurvivorsOnWin: number;
  avgSurvivorsOnLoss: number;
  /** Combates ganados en menos de 10 s (Victoria fulminante). */
  swiftWins: number;
}

/** Corre el mismo combate muchas veces (el azar cambia esquivas y críticos). */
export function runBatch(sandbox: Sandbox, runs: number, random: Random): BatchStats {
  const stats: BatchStats = { runs, wins: 0, losses: 0, draws: 0, avgTime: 0, avgSurvivorsOnWin: 0, avgSurvivorsOnLoss: 0, swiftWins: 0 };
  let winSurvivors = 0;
  let lossSurvivors = 0;
  for (let i = 0; i < runs; i++) {
    const result = combatResult(simulateCombat(sandboxCombat(sandbox), random));
    stats.avgTime += result.time / runs;
    if (result.winner === 'player') {
      stats.wins += 1;
      winSurvivors += result.player.survivors.length;
      if (result.time < 10) stats.swiftWins += 1;
    } else if (result.winner === 'enemy') {
      stats.losses += 1;
      lossSurvivors += result.enemy.survivors.length;
    } else {
      stats.draws += 1;
    }
  }
  stats.avgTime = Math.round(stats.avgTime * 10) / 10;
  stats.avgSurvivorsOnWin = stats.wins ? Math.round((winSurvivors / stats.wins) * 10) / 10 : 0;
  stats.avgSurvivorsOnLoss = stats.losses ? Math.round((lossSurvivors / stats.losses) * 10) / 10 : 0;
  return stats;
}
