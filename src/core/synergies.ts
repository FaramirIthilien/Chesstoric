import type { UnitDefinition } from './types';
import { TRAITS, type TraitId, type TraitTier } from './data/traits';

export type TraitCounts = Record<TraitId, number>;

function emptyCounts(): TraitCounts {
  return Object.fromEntries(TRAITS.map((t) => [t.id, 0])) as TraitCounts;
}

/**
 * Cuenta los rasgos de un conjunto de personajes.
 * - Cada personaje cuenta una sola vez aunque haya varias copias (se cuentan personajes distintos).
 * - Suma a su era, a sus dos roles y a su origen.
 * - Un Mítico suma a Oriental y a Occidental.
 */
export function countTraits(units: readonly UnitDefinition[]): TraitCounts {
  const counts = emptyCounts();
  const seen = new Set<string>();
  for (const unit of units) {
    if (seen.has(unit.id)) continue;
    seen.add(unit.id);
    counts[unit.era] += 1;
    for (const role of unit.roles) counts[role] += 1;
    if (unit.origin === 'mitico') {
      counts.oriental += 1;
      counts.occidental += 1;
    } else {
      counts[unit.origin] += 1;
    }
  }
  return counts;
}

/** El nivel activo más alto de un rasgo para una cantidad dada, o null si no llega al primero. */
export function activeTier(traitId: TraitId, count: number): TraitTier | null {
  const trait = TRAITS.find((t) => t.id === traitId);
  if (!trait) return null;
  let active: TraitTier | null = null;
  for (const tier of trait.tiers) if (count >= tier.count) active = tier;
  return active;
}
