import type { GameState, PlayerState, Random } from './types';
import { BENCH_SIZE, STARTING_HP, STARTING_LOYALTY } from './data/rules';
import { createPool } from './pool';
import { rollShop } from './shop';

export function createPlayer(): PlayerState {
  return {
    hp: STARTING_HP,
    loyalty: STARTING_LOYALTY,
    eternity: 1,
    xp: 0,
    glory: 0,
    resilience: 0,
    freeRerolls: 0,
    bench: Array.from({ length: BENCH_SIZE }, () => null),
    board: [],
    shop: [],
    winStreak: 0,
    lossStreak: 0,
    retreatStreak: 0,
    isabelWins: 0,
    lastSeenEnemyBoard: null,
  };
}

/** Partida nueva: ronda 1, pool lleno y la primera tienda ya tirada. */
export function createGame(random: Random): GameState {
  const state: GameState = { round: 1, pool: createPool(), player: createPlayer(), nextInstanceId: 1 };
  return rollShop(state, random);
}
