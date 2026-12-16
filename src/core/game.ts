import type { GameState, PlayerState, Random } from './types';
import { BENCH_SIZE, STARTING_HP, STARTING_LOYALTY } from './data/rules';
import { createPool } from './pool';
import { rollShop } from './shop';
import { shuffleArenas } from './arena';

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
    lastSeenEnemyRoster: null,
  };
}

/** Partida nueva: ronda 1, pool lleno y la primera tienda de los dos jugadores ya tirada. */
export function createGame(random: Random): GameState {
  const state: GameState = {
    round: 1,
    pool: createPool(),
    player: createPlayer(),
    rival: createPlayer(),
    nextInstanceId: 1,
    winner: null,
    arenaOrder: [],
    lastRound: null,
  };
  const rolled = withSide(rollShop(state, random), 'rival', (s) => rollShop(s, random));
  return { ...rolled, arenaOrder: shuffleArenas(random) };
}

/**
 * Corre una función de jugador sobre el rival: intercambia `player` y `rival`, la aplica y los
 * vuelve a su lugar. Así la tienda, la banca y la economía sirven igual para los dos.
 */
export function withSide(
  state: GameState,
  side: 'player' | 'rival',
  fn: (s: GameState) => GameState,
): GameState {
  if (side === 'player') return fn(state);
  const out = fn({ ...state, player: state.rival, rival: state.player });
  return { ...out, player: out.rival, rival: out.player };
}
