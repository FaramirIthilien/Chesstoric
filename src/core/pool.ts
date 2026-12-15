import type { Pool, Stars } from './types';
import { UNITS, getUnit } from './data/units';
import { POOL_COPIES } from './data/rules';

// Pool compartido: cantidad limitada de copias de cada personaje.
// Las cartas que están en una tienda ya salieron del pool; vuelven al refrescar o al vender.

export function createPool(): Pool {
  return Object.fromEntries(UNITS.map((u) => [u.id, POOL_COPIES[u.cost]]));
}

/** Copias de 1 estrella que representa una unidad (★ = 1, ★★ = 3, ★★★ = 9). */
export function copiesForStars(stars: Stars): number {
  return 3 ** (stars - 1);
}

export function takeFromPool(pool: Pool, defId: string, amount = 1): Pool {
  getUnit(defId);
  const left = pool[defId] ?? 0;
  if (left < amount) throw new Error(`No quedan copias de ${defId} en el pool`);
  return { ...pool, [defId]: left - amount };
}

export function returnToPool(pool: Pool, defId: string, amount = 1): Pool {
  getUnit(defId);
  return { ...pool, [defId]: (pool[defId] ?? 0) + amount };
}
