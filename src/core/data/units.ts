import type { Stats, UnitDefinition } from '../types';

// Los 15 personajes del MVP (docs/DISENO.md v1.3).
//
// Cómo salen los stats base (rango Milicia), para que balancear sea editar números:
//   1. Costo:  vida / ataque / velocidad = 1: 550/45/0.65 · 2: 650/50/0.70 · 3: 750/60/0.75
//                                          4: 900/70/0.80 · 5: 1050/85/0.85
//   2. Rol principal (el primero de `roles`):
//        Héroe    vida ×1.2, ataque ×0.9,  rango 1, armadura 40, Determinación 80
//        Guerrero vida ×1.0, ataque ×1.1,  rango 1, armadura 25, Determinación 60
//        Sabio    vida ×0.85, ataque ×0.85, rango 3, armadura 15, Determinación 60
//        Genio    vida ×1.0, ataque ×1.0,  rango 2, armadura 25, Determinación 70
//   3. Era (compensa la Tecnología): Antigüedad ×1.12, Medieval ×1.06, Edad Moderna ×1.0
//      sobre vida, ataque y armadura. Los modernos son más frágiles pero tienen 20 de TEC.
// Excepción: Isabel la Católica necesita 110 de Determinación (habilidad fuerte para costo 1).

const s = (
  maxHp: number,
  attack: number,
  attackSpeed: number,
  range: number,
  armor: number,
  maxResolve: number,
): Stats => ({ maxHp, attack, attackSpeed, range, armor, maxResolve, startResolve: 0 });

export const UNITS: readonly UnitDefinition[] = [
  // ── Costo 1 ──────────────────────────────────────────────
  {
    id: 'guan-yu',
    name: 'Guan Yu',
    cost: 1,
    era: 'antiguedad',
    roles: ['guerrero', 'sabio'],
    origin: 'oriental',
    baseStats: s(620, 55, 0.65, 1, 30, 60),
    ability: {
      id: 'guadana-dragon',
      name: 'Guadaña del Dragón',
      text: 'Golpe en arco a los enemigos adyacentes.',
    },
    passive: {
      id: 'juramento-melocotones',
      name: 'Juramento del Jardín de Melocotones',
      text: 'La primera vez en el combate que un aliado adyacente baja del 30% de vida, gana +20% de daño por 4 s.',
      kind: 'dano',
    },
  },
  {
    id: 'anibal',
    name: 'Aníbal',
    cost: 1,
    era: 'antiguedad',
    roles: ['genio', 'heroe'],
    origin: 'mitico',
    baseStats: s(620, 50, 0.65, 2, 30, 70),
    ability: {
      id: 'media-luna',
      name: 'Media luna (Cannas)',
      text: 'Los aliados cercanos rodean a su objetivo y todos le hacen +30% de daño por 3 s.',
    },
    passive: {
      id: 'cruce-alpes',
      name: 'Cruce de los Alpes',
      text: 'Si empieza el combate en una columna lateral, arranca con 30 de Determinación.',
      kind: 'tactica',
    },
  },
  {
    id: 'isabel',
    name: 'Isabel la Católica',
    cost: 1,
    era: 'medieval',
    roles: ['sabio', 'genio'],
    origin: 'occidental',
    baseStats: s(500, 41, 0.65, 3, 15, 110),
    ability: {
      id: 'vasallos-corona',
      name: 'Vasallos de la Corona',
      text: 'El enemigo Oriental más cercano pasa a contar como Occidental por 3 s. Si no hay enemigos Orientales, cura 15% de vida al aliado con menos vida.',
    },
    passive: {
      id: 'patrona-nuevo-mundo',
      name: 'Patrona del Nuevo Mundo',
      text: 'Cada 3 rondas ganadas con ella en el tablero, +1 de Lealtad.',
      kind: 'economia',
    },
    note: 'Impulsó la Inquisición española y en 1492 firmó, junto con Fernando, la expulsión de los judíos de sus reinos.',
  },
  {
    id: 'wallace',
    name: 'William Wallace',
    cost: 1,
    era: 'medieval',
    roles: ['heroe', 'guerrero'],
    origin: 'occidental',
    baseStats: s(700, 43, 0.65, 1, 40, 80),
    ability: {
      id: 'corazon-valiente',
      name: 'Corazón valiente',
      text: 'Atrae a los enemigos cercanos y gana +30 de armadura por 3 s.',
    },
    passive: {
      id: 'libertad',
      name: 'Libertad',
      text: 'Al bajar del 50% de vida gana +25% de velocidad de ataque hasta el fin del combate.',
      kind: 'dano',
    },
  },

  // ── Costo 2 ──────────────────────────────────────────────
  {
    id: 'juana',
    name: 'Juana de Arco',
    cost: 2,
    era: 'medieval',
    roles: ['heroe', 'sabio'],
    origin: 'occidental',
    baseStats: s(830, 48, 0.7, 1, 40, 80),
    ability: { id: 'estandarte', name: 'Estandarte', text: 'Escudo a los aliados cercanos.' },
    passive: {
      id: 'martir',
      name: 'Mártir',
      text: 'Al morir, todos los aliados ganan 20 de Determinación.',
      kind: 'soporte',
    },
  },
  {
    id: 'confucio',
    name: 'Confucio',
    cost: 2,
    era: 'antiguedad',
    roles: ['sabio', 'heroe'],
    origin: 'oriental',
    baseStats: s(620, 48, 0.7, 3, 15, 60),
    ability: {
      id: 'armonia',
      name: 'Armonía',
      text: 'Los enemigos cercanos hacen 30% menos daño por 3 s.',
    },
    passive: {
      id: 'maestro',
      name: 'Maestro',
      text: 'Los aliados adyacentes ganan +2 de Determinación por segundo.',
      kind: 'soporte',
    },
  },
  {
    id: 'musashi',
    name: 'Miyamoto Musashi',
    cost: 2,
    era: 'moderna',
    roles: ['guerrero', 'heroe'],
    origin: 'oriental',
    baseStats: s(650, 55, 0.7, 1, 25, 60),
    ability: { id: 'dos-espadas', name: 'Dos espadas', text: 'Ataca dos veces por 4 s.' },
    passive: {
      id: 'invicto-duelos',
      name: 'Invicto en duelos',
      text: 'Cada vez que derrota a un enemigo, recupera 15% de su vida.',
      kind: 'sosten',
    },
  },

  // ── Costo 3 ──────────────────────────────────────────────
  {
    id: 'saladino',
    name: 'Saladino',
    cost: 3,
    era: 'medieval',
    roles: ['guerrero', 'sabio'],
    origin: 'mitico',
    baseStats: s(800, 70, 0.75, 1, 25, 60),
    ability: { id: 'carga', name: 'Carga', text: 'Daño extra al primer objetivo.' },
    passive: {
      id: 'caballerosidad',
      name: 'Caballerosidad',
      text: 'Cuando derrota a un enemigo, el aliado con menos vida recupera 10% de su vida.',
      kind: 'soporte',
    },
  },
  {
    id: 'yi',
    name: 'Yi Sun-sin',
    cost: 3,
    era: 'moderna',
    roles: ['genio', 'heroe'],
    origin: 'oriental',
    baseStats: s(750, 60, 0.75, 2, 25, 70),
    ability: {
      id: 'barcos-tortuga',
      name: 'Barcos tortuga',
      text: 'Escudo a la línea trasera aliada.',
    },
    passive: {
      id: 'myeongnyang',
      name: 'Myeongnyang',
      text: 'Si su equipo tiene menos unidades vivas que el rival, los aliados reciben 15% menos daño.',
      kind: 'defensa',
    },
  },
  {
    id: 'lutero',
    name: 'Martín Lutero',
    cost: 3,
    era: 'moderna',
    roles: ['sabio', 'heroe'],
    origin: 'occidental',
    baseStats: s(640, 51, 0.75, 3, 15, 60),
    ability: {
      id: '95-tesis',
      name: 'Las 95 tesis',
      text: 'Quita escudos y mejoras a los enemigos cercanos y los silencia por 2 s.',
    },
    passive: {
      id: 'aqui-estoy',
      name: 'Aquí estoy',
      text: 'No puede ser aturdido, silenciado ni desplazado. El destierro de Descartes sí lo afecta.',
      kind: 'defensa',
    },
    note: 'En sus últimos años escribió textos antijudíos, como Sobre los judíos y sus mentiras (1543).',
  },

  // ── Costo 4 ──────────────────────────────────────────────
  {
    id: 'boudica',
    name: 'Boudica',
    cost: 4,
    era: 'antiguedad',
    roles: ['guerrero', 'heroe'],
    origin: 'occidental',
    baseStats: s(1010, 86, 0.8, 1, 30, 60),
    ability: {
      id: 'carro-guerra',
      name: 'Carro de guerra',
      text: 'Atraviesa la línea enemiga dañando a todos a su paso.',
    },
    passive: {
      id: 'venganza-icenos',
      name: 'Venganza de los icenos',
      text: '+5% de daño por cada aliado que muere en el combate (máximo +25%).',
      kind: 'dano',
    },
  },
  {
    id: 'cesar',
    name: 'Julio César',
    cost: 4,
    era: 'antiguedad',
    roles: ['genio', 'guerrero'],
    origin: 'mitico',
    baseStats: s(1010, 78, 0.8, 2, 30, 70),
    ability: {
      id: 'veni-vidi-vici',
      name: 'Veni, vidi, vici',
      text: 'Los aliados ganan +30% de daño por 4 s.',
    },
    passive: {
      id: 'disciplina-romana',
      name: 'Disciplina romana',
      text: 'Los aliados en su misma fila ganan +10 de armadura.',
      kind: 'defensa',
    },
  },
  {
    id: 'soliman',
    name: 'Solimán el Magnífico',
    cost: 4,
    era: 'moderna',
    roles: ['genio', 'sabio'],
    origin: 'oriental',
    baseStats: s(900, 70, 0.8, 2, 25, 70),
    ability: {
      id: 'legislador',
      name: 'El Legislador',
      text: 'Los aliados ganan +20 de armadura y +20% de velocidad de ataque por 4 s.',
    },
    passive: {
      id: 'mecenas',
      name: 'Mecenas',
      text: 'Los Sabios aliados ganan +2 de Determinación por segundo.',
      kind: 'soporte',
    },
  },

  // ── Costo 5 ──────────────────────────────────────────────
  {
    id: 'gengis',
    name: 'Gengis Kan',
    cost: 5,
    era: 'medieval',
    roles: ['genio', 'guerrero'],
    origin: 'oriental',
    baseStats: s(1110, 90, 0.85, 2, 25, 70),
    ability: { id: 'horda', name: 'Horda', text: 'Invoca 2 jinetes temporales.' },
    passive: {
      id: 'gran-kan',
      name: 'Gran Kan',
      text: 'Cada vez que muere un enemigo, todos los aliados ganan +5% de velocidad de ataque hasta el fin del combate.',
      kind: 'dano',
    },
    note: 'Sus conquistas costaron millones de vidas: ciudades enteras, como Merv o Nishapur, fueron arrasadas.',
  },
  {
    id: 'descartes',
    name: 'René Descartes',
    cost: 5,
    era: 'moderna',
    roles: ['sabio', 'genio'],
    origin: 'occidental',
    baseStats: s(890, 72, 0.85, 3, 15, 60),
    ability: {
      id: 'pienso-existo',
      name: 'Pienso, luego existo',
      text: 'Destierra a 2 enemigos del combate por 3 s.',
    },
    passive: {
      id: 'duda-metodica',
      name: 'Duda metódica',
      text: 'La primera habilidad enemiga que lo afecta en cada combate se anula.',
      kind: 'defensa',
    },
  },
];

/** Multiplicador de vida y ataque por rango (Milicia, Soldado, Élite). */
export const RANK_MULTIPLIER: Readonly<Record<1 | 2 | 3, number>> = { 1: 1, 2: 1.8, 3: 3.2 };

const BY_ID = new Map(UNITS.map((u) => [u.id, u]));

/** Como getUnit, pero devuelve null si el id no es un personaje del elenco. */
export function findUnitDef(id: string): UnitDefinition | null {
  return BY_ID.get(id) ?? null;
}

export function getUnit(id: string): UnitDefinition {
  const unit = BY_ID.get(id);
  if (!unit) throw new Error(`Personaje desconocido: ${id}`);
  return unit;
}
