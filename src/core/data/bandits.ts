import type { Stats, UnitInstance } from '../types';

// Bandidos: rivales fijos de las rondas 1 a 3 (docs/DISENO.md, Ronda).
// No tienen rasgos, habilidad ni pasiva, y no salen del pool.

export interface BanditDefinition {
  id: string;
  name: string;
  baseStats: Stats;
}

const s = (maxHp: number, attack: number, attackSpeed: number, range: number, armor: number): Stats => ({
  maxHp,
  attack,
  attackSpeed,
  range,
  armor,
  maxResolve: 0,
  startResolve: 0,
});

export const BANDITS: readonly BanditDefinition[] = [
  { id: 'bandido', name: 'Bandido', baseStats: s(420, 32, 0.6, 1, 10) },
  { id: 'arquero-bandido', name: 'Arquero bandido', baseStats: s(320, 30, 0.6, 3, 5) },
  { id: 'jefe-bandido', name: 'Jefe de los bandidos', baseStats: s(800, 48, 0.65, 1, 25) },
];

const BY_ID = new Map(BANDITS.map((b) => [b.id, b]));

export function findBandit(id: string): BanditDefinition | null {
  return BY_ID.get(id) ?? null;
}

const b = (n: number, defId: string, row: number, col: number): UnitInstance => ({
  instanceId: `b${n}`,
  defId,
  rank: 1,
  position: { row, col },
});

/** Formación de los bandidos en cada ronda (posiciones desde su lado, fila 0 = adelante). */
export const BANDIT_WAVES: readonly (readonly UnitInstance[])[] = [
  [b(1, 'bandido', 0, 2), b(2, 'bandido', 0, 4)],
  [b(1, 'bandido', 0, 2), b(2, 'bandido', 0, 4), b(3, 'arquero-bandido', 2, 3)],
  [b(1, 'bandido', 0, 1), b(2, 'jefe-bandido', 0, 3), b(3, 'bandido', 0, 5), b(4, 'arquero-bandido', 2, 3)],
];

/** Formación de bandidos para una ronda (1 a 3). */
export function banditWave(round: number): UnitInstance[] {
  const wave = BANDIT_WAVES[Math.min(Math.max(round, 1), BANDIT_WAVES.length) - 1];
  return wave.map((u) => ({ ...u, position: { ...u.position } }));
}
