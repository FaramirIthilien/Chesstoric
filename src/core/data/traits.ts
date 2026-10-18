import type { Era, Role } from '../types';

// Sinergias del MVP (docs/DISENO.md v1.3).
// Cada nivel tiene un umbral (`count`) y un texto. Los efectos numéricos se aplican
// en el motor de combate (Fase 4); acá van los valores para que balancear sea editar datos.

export type TraitId = Era | Role | 'oriental' | 'occidental';
export type TraitKind = 'era' | 'rol' | 'origen';

export interface TraitTier {
  count: number;
  /** Valor numérico del bonus en este nivel (unidades según `unit`). 0 si no aplica. */
  value: number;
  text: string;
}

export interface TraitDefinition {
  id: TraitId;
  name: string;
  kind: TraitKind;
  /** Qué representa `value`: armadura, % de velocidad, etc. */
  unit: string;
  /** 'equipo' = todos los aliados; 'miembros' = solo quienes tienen el rasgo. */
  target: 'equipo' | 'miembros' | 'jugador';
  tiers: readonly TraitTier[];
}

export const TRAITS: readonly TraitDefinition[] = [
  {
    id: 'antiguedad',
    name: 'Antigüedad',
    kind: 'era',
    unit: 'vida',
    target: 'equipo',
    tiers: [
      { count: 2, value: 100, text: '+100 de vida a todo el equipo' },
      { count: 4, value: 250, text: '+250 de vida a todo el equipo' },
    ],
  },
  {
    id: 'medieval',
    name: 'Medieval',
    kind: 'era',
    unit: '% velocidad de ataque',
    target: 'equipo',
    tiers: [
      { count: 2, value: 10, text: '+10% de velocidad de ataque' },
      { count: 4, value: 30, text: '+30% de velocidad de ataque' },
    ],
  },
  {
    id: 'moderna',
    name: 'Edad Moderna',
    kind: 'era',
    unit: 'Tecnología',
    target: 'equipo',
    tiers: [
      { count: 2, value: 10, text: '+10 de Tecnología a todo el equipo' },
      { count: 4, value: 25, text: '+25 de Tecnología a todo el equipo' },
    ],
  },
  {
    id: 'heroe',
    name: 'Héroe',
    kind: 'rol',
    unit: 'armadura',
    target: 'miembros',
    tiers: [
      { count: 2, value: 10, text: '+10 de armadura a Héroes' },
      { count: 4, value: 25, text: '+25 de armadura a Héroes' },
      { count: 6, value: 45, text: '+45 de armadura a Héroes' },
    ],
  },
  {
    id: 'guerrero',
    name: 'Guerrero',
    kind: 'rol',
    unit: 'ataque',
    target: 'miembros',
    tiers: [
      { count: 2, value: 5, text: '+5 de daño de ataque a Guerreros' },
      { count: 4, value: 15, text: '+15 de daño de ataque a Guerreros' },
      { count: 6, value: 30, text: '+30 de daño de ataque a Guerreros' },
    ],
  },
  {
    id: 'sabio',
    name: 'Sabio',
    kind: 'rol',
    unit: 'Determinación por segundo',
    target: 'miembros',
    tiers: [
      { count: 2, value: 3, text: '+3 de Determinación por segundo a Sabios' },
      { count: 4, value: 8, text: '+8 de Determinación por segundo a Sabios' },
      { count: 6, value: 15, text: '+15 de Determinación por segundo a Sabios' },
    ],
  },
  {
    id: 'genio',
    name: 'Genio militar',
    kind: 'rol',
    unit: 'nivel de informe',
    target: 'jugador',
    tiers: [
      {
        count: 2,
        value: 1,
        text: 'Informe de batalla: ves la última formación de un rival ya enfrentado',
      },
      {
        count: 4,
        value: 2,
        text: 'Inteligencia: además ves qué compró, vendió o mejoró desde ese combate',
      },
      { count: 6, value: 3, text: 'Contraespionaje: el rival no recibe informes sobre vos' },
    ],
  },
  {
    id: 'oriental',
    name: 'Oriental',
    kind: 'origen',
    unit: '% esquiva',
    target: 'miembros',
    tiers: [
      { count: 3, value: 15, text: '15% de probabilidad de esquivar ataques' },
      { count: 6, value: 35, text: '35% de probabilidad de esquivar ataques' },
    ],
  },
  {
    id: 'occidental',
    name: 'Occidental',
    kind: 'origen',
    unit: '% crítico',
    target: 'miembros',
    tiers: [
      { count: 3, value: 15, text: '15% de golpe crítico (× 1.5 de daño)' },
      { count: 6, value: 35, text: '35% de golpe crítico (× 1.5 de daño)' },
    ],
  },
];

/** Tecnología base según la era. Cada punto potencia un 1% el daño, la curación y los escudos de la habilidad. */
export const TECH_BY_ERA: Readonly<Record<Era, number>> = {
  antiguedad: 0,
  medieval: 10,
  moderna: 20,
};

const BY_ID = new Map(TRAITS.map((t) => [t.id, t]));

export function getTrait(id: TraitId): TraitDefinition {
  const trait = BY_ID.get(id);
  if (!trait) throw new Error(`Rasgo desconocido: ${id}`);
  return trait;
}
