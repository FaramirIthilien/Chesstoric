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

// ── Rondas y economía (docs/DISENO.md, Ronda; Gloria y Resiliencia; Retirada y Olvido) ──

/** Rondas contra bandidos fijos; desde la siguiente, contra el rival de IA. */
export const BANDIT_ROUNDS = 3;
/** Lealtad por ronda, y extra por ganarla. */
export const ROUND_INCOME = 5;
export const WIN_BONUS = 1;
/** XP gratis por ronda. */
export const FREE_XP = 2;
/** Daño base al perder: 2, y +1 cada 5 rondas (rondas 6, 11, 16…). */
export const BASE_DAMAGE = 2;
export const DAMAGE_STEP_ROUNDS = 5;
/** Victoria fulminante: ganar en menos de estos segundos. */
export const SWIFT_VICTORY_TIME = 10;
/** La Retirada se puede elegir hasta estos segundos de combate. */
export const RETREAT_WINDOW = 10;
/** Con esta cantidad de Retiradas seguidas aparece el aviso; una más es Olvido. */
export const RETREAT_WARNING = 3;
export const RETREATS_TO_OBLIVION = 4;
/** Si la diferencia de vida es menor o igual a esto, los dos usan el multiplicador ×1. */
export const EVEN_HP_MARGIN = 10;
/** Multiplicadores por puesto: [Gloria, Resiliencia]. */
export const PLACEMENT_MULTIPLIER = {
  ahead: [1.5, 0.5],
  even: [1, 1],
  behind: [0.5, 1.5],
} as const;
/** Revancha: cada punto de Resiliencia da esto. */
export const REVENGE_XP_PER_POINT = 2;
export const REVENGE_REROLLS_PER_POINT = 1;
/** Patrona del Nuevo Mundo (Isabel): cada tantas victorias con ella, tanta Lealtad. */
export const ISABEL_WINS_NEEDED = 3;
export const ISABEL_BONUS = 1;

/** Lealtad que da cobrar la Gloria: Gloria + 1 por cada 3 puntos. */
export function gloryToLoyalty(glory: number): number {
  return glory + Math.floor(glory / 3);
}

/** Daño base al perder en una ronda. */
export function baseDamage(round: number): number {
  return BASE_DAMAGE + Math.floor((round - 1) / DAMAGE_STEP_ROUNDS);
}
