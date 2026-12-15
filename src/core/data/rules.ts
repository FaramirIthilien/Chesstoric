import type { Cost, Rank } from '../types';

// Números base de docs/DISENO.md (Reglas base y Tienda). Balancear = editar acá.

export const STARTING_HP = 100;
export const STARTING_LOYALTY = 2;

export const BOARD_ROWS = 4;
export const BOARD_COLS = 7;
export const BENCH_SIZE = 9;
export const SHOP_SIZE = 5;

/** Lealtad que cuesta refrescar la tienda. */
export const REROLL_COST = 2;
/** Lealtad que cuesta comprar XP, y cuánta XP da. */
export const XP_BUY_COST = 4;
export const XP_BUY_AMOUNT = 4;

export const MAX_ETERNITY = 8;
/** XP para pasar de cada Eternidad a la siguiente: índice 0 = I→II … índice 6 = VII→VIII. */
export const XP_TO_NEXT: readonly number[] = [2, 6, 10, 20, 36, 48, 72];

/** Copias de cada personaje en el pool compartido, según su costo. */
export const POOL_COPIES: Readonly<Record<Cost, number>> = { 1: 29, 2: 22, 3: 18, 4: 12, 5: 10 };

/**
 * Probabilidad (%) de cada costo en la tienda según la Eternidad.
 * Índice 0 = Eternidad I. Cada fila suma 100.
 */
export const SHOP_ODDS: readonly (readonly [number, number, number, number, number])[] = [
  [100, 0, 0, 0, 0],
  [100, 0, 0, 0, 0],
  [75, 25, 0, 0, 0],
  [55, 30, 15, 0, 0],
  [45, 33, 20, 2, 0],
  [40, 35, 20, 5, 0],
  [30, 35, 25, 9, 1],
  [20, 30, 30, 15, 5],
];

/** Nombre de cada rango. Reemplazan a las estrellas de TFT. */
export const RANK_NAMES: Readonly<Record<Rank, string>> = { 1: 'Milicia', 2: 'Soldado', 3: 'Élite' };

/** Cómo se lee el rango al lado del nombre: "de Milicia", "Soldado", "de Élite". */
export function rankLabel(rank: Rank): string {
  return rank === 2 ? RANK_NAMES[2] : `de ${RANK_NAMES[rank]}`;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/** "Eternidad III" en vez de "nivel 3". */
export function eternityLabel(eternity: number): string {
  return `Eternidad ${ROMAN[eternity - 1] ?? eternity}`;
}
