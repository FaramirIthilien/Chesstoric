import { BANDIT_ROUNDS } from './rules';

// Arenas: cada ronda contra el rival se pelea en una batalla histórica con su terreno y su regla.
// El terreno va por casilla (8 filas × 7 columnas, la fila 0 es el fondo del rival) y cambia cómo
// se mueve y pelea quien está parado ahí. Cada arena tiene además una regla que la afecta entera.
//
// Los mapas son asimétricos: cada mitad tiene el terreno de un bando de la batalla real. La fila 0
// es el fondo del rival y la 7, el fondo del jugador (el jugador siempre pelea desde abajo).

export type Terrain = 'llano' | 'agua' | 'roca' | 'barro' | 'bosque' | 'colina' | 'ruinas';

export interface TerrainInfo {
  id: Terrain;
  name: string;
  text: string;
  /** Se puede parar y caminar ahí. */
  walkable: boolean;
  /** Multiplica el tiempo para entrar a la casilla. */
  moveFactor: number;
  /** Probabilidad extra de esquivar (puntos de %). */
  dodge: number;
  /** Alcance extra para unidades a distancia (alcance 2 o más). */
  rangeBonus: number;
  /** Multiplica el daño que hace quien está parado ahí. */
  damageDealt: number;
  /** Multiplica el daño que recibe quien está parado ahí. */
  damageTaken: number;
}

export const TERRAIN: Readonly<Record<Terrain, TerrainInfo>> = {
  llano: { id: 'llano', name: 'Llano', text: 'Sin efecto.', walkable: true, moveFactor: 1, dodge: 0, rangeBonus: 0, damageDealt: 1, damageTaken: 1 },
  agua: { id: 'agua', name: 'Agua', text: 'No se puede pisar.', walkable: false, moveFactor: 1, dodge: 0, rangeBonus: 0, damageDealt: 1, damageTaken: 1 },
  roca: { id: 'roca', name: 'Obstáculo', text: 'No se puede pisar.', walkable: false, moveFactor: 1, dodge: 0, rangeBonus: 0, damageDealt: 1, damageTaken: 1 },
  barro: { id: 'barro', name: 'Barro o nieve', text: 'Cuesta el doble moverse.', walkable: true, moveFactor: 2, dodge: 0, rangeBonus: 0, damageDealt: 1, damageTaken: 1 },
  bosque: { id: 'bosque', name: 'Bosque', text: 'Más lento; +20% de esquiva para quien está ahí.', walkable: true, moveFactor: 1.5, dodge: 20, rangeBonus: 0, damageDealt: 1, damageTaken: 1 },
  colina: { id: 'colina', name: 'Colina', text: 'Más lento al subir; +10% de daño y +1 de alcance a distancia.', walkable: true, moveFactor: 1.5, dodge: 0, rangeBonus: 1, damageDealt: 1.1, damageTaken: 1 },
  ruinas: { id: 'ruinas', name: 'Ruinas', text: 'Más lento; quien está ahí recibe 20% menos daño.', walkable: true, moveFactor: 1.5, dodge: 0, rangeBonus: 0, damageDealt: 1, damageTaken: 0.8 },
};

const GLYPH: Readonly<Record<string, Terrain>> = {
  '.': 'llano',
  '~': 'agua',
  '#': 'roca',
  ',': 'barro',
  T: 'bosque',
  '^': 'colina',
  R: 'ruinas',
};

export type ArenaRule =
  | 'ninguna' | 'invierno' | 'flancos' | 'carrera' | 'abordaje' | 'llanura'
  | 'niebla' | 'emboscada' | 'falange' | 'carga-final' | 'lluvia';

/** Números de las reglas de arena. Balancear = editar acá. */
export const RULE_VALUES = {
  invierno: 0.85, // velocidad de ataque de todos
  flancos: 1.15, // daño desde las dos columnas de cada costado
  carrera: 0.5, // tiempo para moverse
  abordaje: 1.15, // daño cuerpo a cuerpo
  llanura: 0.67, // tiempo para moverse
  niebla: 6, // segundos con −1 de alcance
  emboscada: 30, // Determinación inicial en el bosque
  falange: 1.15, // daño que recibe quien está en el barro
  cargaFinal: { from: 15, speed: 1.25 }, // desde qué segundo y cuánta velocidad de ataque
  lluvia: 0.85, // velocidad de ataque a distancia
} as const;

/** Estilo visual del suelo en 3D. */
export type ArenaTheme = 'pasto' | 'nieve' | 'trigo' | 'pantano' | 'cubierta' | 'arena' | 'escarcha' | 'bosque' | 'piedra' | 'seco' | 'lluvia';

export interface ArenaDefinition {
  id: string;
  name: string;
  /** "216 a. C.", "1805"… */
  year: string;
  /** 1 a 3: cuánto complica el terreno. */
  difficulty: 1 | 2 | 3;
  rule: ArenaRule;
  ruleName: string;
  ruleText: string;
  /** Una línea de historia, para la pantalla de la próxima batalla. */
  history: string;
  theme: ArenaTheme;
  /** Terreno completo de la arena: 8 filas × 7 columnas. */
  terrain: readonly (readonly Terrain[])[];
}

interface ArenaSpec extends Omit<ArenaDefinition, 'terrain'> {
  /**
   * Mapa completo: 8 filas de 7 casillas. Filas 0 a 3 = mitad del rival (la 0 es su fondo),
   * filas 4 a 7 = mitad del jugador (la 7 es su fondo).
   * . llano  ~ agua  # obstáculo  , barro o nieve  T bosque  ^ colina  R ruinas
   */
  map: readonly string[];
}

function buildTerrain(map: readonly string[]): Terrain[][] {
  return map.map((row) =>
    [...row].map((g) => {
      const t = GLYPH[g];
      if (!t) throw new Error(`Terreno desconocido: ${g}`);
      return t;
    }),
  );
}

const SPECS: readonly ArenaSpec[] = [
  {
    id: 'campo', name: 'Campo abierto', year: '', difficulty: 1, rule: 'ninguna', ruleName: 'Sin regla', ruleText: 'Terreno parejo.',
    history: 'Donde se cruzan los bandidos del camino.', theme: 'pasto',
    map: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ],
  },
  {
    id: 'cannas', name: 'Cannas', year: '216 a. C.', difficulty: 1, rule: 'flancos', ruleName: 'Envolvimiento',
    ruleText: 'Las unidades en las dos columnas de cada costado hacen +15% de daño.',
    history: 'Aníbal rodeó a un ejército romano el doble de grande con su media luna.', theme: 'trigo',
    map: [
      '~......',
      '~......',
      '~~.....',
      '~......',
      '~......',
      '~,.....',
      '~~.....',
      '~~~....',
    ],
  },
  {
    id: 'maraton', name: 'Maratón', year: '490 a. C.', difficulty: 2, rule: 'carrera', ruleName: 'A la carrera',
    ruleText: 'Todos se mueven el doble de rápido.',
    history: 'Los hoplitas atenienses cruzaron la llanura corriendo, entre el pantano y el mar.', theme: 'pantano',
    map: [
      '~~~,,~~',
      ',,.....',
      ',,.....',
      ',......',
      ',......',
      ',,.....',
      '..^.^..',
      '.^^.^^.',
    ],
  },
  {
    id: 'gaugamela', name: 'Gaugamela', year: '331 a. C.', difficulty: 1, rule: 'llanura', ruleName: 'Llanura allanada',
    ruleText: 'Darío allanó el campo para sus carros: todos se mueven un 50% más rápido.',
    history: 'Alejandro Magno abrió una brecha en el centro persa y fue directo por Darío.', theme: 'arena',
    map: [
      '.......',
      '.......',
      '.......',
      '#..#..#',
      '.......',
      '..,...,',
      '.,..^..',
      '^..,...',
    ],
  },
  {
    id: 'cinoscefalos', name: 'Cinoscéfalos', year: '197 a. C.', difficulty: 2, rule: 'falange', ruleName: 'Falange desordenada',
    ruleText: 'Entre las lomas quebradas se desarma la formación: quien está en el barro recibe +15% de daño.',
    history: 'En las lomas de las "cabezas de perro", entre la niebla, la falange de Filipo V se desordenó y un tribuno romano la atacó por la espalda.', theme: 'piedra',
    map: [
      '..,....',
      '.^^,...',
      '^^.^^.,',
      '.^,.^^.',
      ',...^.,',
      '.,..,..',
      '..,....',
      '#.....#',
    ],
  },
  {
    id: 'teutoburgo', name: 'Teutoburgo', year: '9 d. C.', difficulty: 3, rule: 'emboscada', ruleName: 'Emboscada',
    ruleText: 'Quien empieza en el bosque arranca con +30 de Determinación.',
    history: 'Arminio emboscó a tres legiones de Varo en el bosque, bajo la lluvia. Roma nunca volvió a Germania.', theme: 'bosque',
    map: [
      'TT^TT^T',
      'T.TT.TT',
      '.T..T.T',
      'T..,..T',
      ',.,..,,',
      'T,.,.,T',
      'TT.,.TT',
      '~T...T~',
    ],
  },
  {
    id: 'sekigahara', name: 'Sekigahara', year: '1600', difficulty: 2, rule: 'lluvia', ruleName: 'Lluvia y niebla',
    ruleText: 'Las cuerdas mojadas: las unidades a distancia atacan 15% más lento.',
    history: 'Tokugawa Ieyasu ganó Japón en una mañana de lluvia; el joven Musashi peleó del lado perdedor.', theme: 'lluvia',
    map: [
      '^^...^^',
      '^..T..^',
      '.,...,^',
      ',.,.,.^',
      '.,.,.,.',
      ',.,.,.,',
      '..,.T..',
      'T.....T',
    ],
  },
  {
    id: 'trafalgar', name: 'Trafalgar', year: '1805', difficulty: 3, rule: 'abordaje', ruleName: 'Abordaje',
    ruleText: 'Dos barcos trabados: se cruza por las pasarelas y el cuerpo a cuerpo hace +15% de daño.',
    history: 'Nelson cortó la línea franco-española y los barcos pelearon casco contra casco.', theme: 'cubierta',
    map: [
      '~.....~',
      '~..#..~',
      '~.....~',
      '~~..~.~',
      '...~.~~',
      '...#..~',
      '......~',
      '~.....~',
    ],
  },
  {
    id: 'austerlitz', name: 'Austerlitz', year: '1805', difficulty: 2, rule: 'niebla', ruleName: 'Niebla de la mañana',
    ruleText: 'Los primeros 6 s hay niebla: todos tienen −1 de alcance (mínimo 1).',
    history: 'Napoleón esperó a que el sol levantara la niebla para tomar los altos de Pratzen.', theme: 'escarcha',
    map: [
      '..^^...',
      '.^^^^..',
      '..^^...',
      '.......',
      '.R..,..',
      '~,.....',
      '......~',
      '.....~~',
    ],
  },
  {
    id: 'maipu', name: 'Maipú', year: '1818', difficulty: 1, rule: 'carga-final', ruleName: 'Carga final',
    ruleText: 'Desde los 15 s, todos atacan 25% más rápido.',
    history: 'San Martín y O’Higgins sellaron la independencia de Chile con el abrazo de Maipú.', theme: 'seco',
    map: [
      '.^^^...',
      '^^^^^..',
      '.^^....',
      '.......',
      '.......',
      '.,.....',
      '.......',
      '.T.....',
    ],
  },
  {
    id: 'stalingrado', name: 'Stalingrado', year: '1942', difficulty: 3, rule: 'invierno', ruleName: 'Invierno',
    ruleText: 'El frío entumece: todos atacan 15% más lento. Un adelanto de una futura expansión al siglo XX.',
    history: 'La ciudad en ruinas se peleó calle por calle y casa por casa durante el invierno ruso.', theme: 'nieve',
    map: [
      '.R..R..',
      'R.#R..R',
      '.R..#R.',
      '..,R,..',
      'R.,..R.',
      '.#R..#.',
      'R..R..R',
      '~~~~~~~',
    ],
  },
];

export const ARENAS: readonly ArenaDefinition[] = SPECS.map(({ map, ...rest }) => ({ ...rest, terrain: buildTerrain(map) }));

/** Las 10 batallas (sin el campo de los bandidos), en orden histórico. */
export const BATTLES: readonly ArenaDefinition[] = ARENAS.filter((a) => a.id !== 'campo');

export const DEFAULT_ARENA = 'campo';

const BY_ID = new Map(ARENAS.map((a) => [a.id, a]));

export function getArena(id: string): ArenaDefinition {
  const arena = BY_ID.get(id);
  if (!arena) throw new Error(`Arena desconocida: ${id}`);
  return arena;
}

/** Terreno de una casilla de la arena (fila 0 a 7, columna 0 a 6). */
export function terrainAt(arena: ArenaDefinition, row: number, col: number): TerrainInfo {
  return TERRAIN[arena.terrain[row]?.[col] ?? 'roca'];
}

/** "★★☆" */
export function difficultyStars(arena: ArenaDefinition): string {
  return '★'.repeat(arena.difficulty) + '☆'.repeat(3 - arena.difficulty);
}

/** Id de la arena de la ronda: campo abierto contra bandidos; después, las batallas en orden. */
export function arenaIdFor(state: { round: number; arenaOrder: readonly string[] }): string {
  if (state.round <= BANDIT_ROUNDS || state.arenaOrder.length === 0) return DEFAULT_ARENA;
  return state.arenaOrder[(state.round - BANDIT_ROUNDS - 1) % state.arenaOrder.length];
}

export function arenaFor(state: { round: number; arenaOrder: readonly string[] }): ArenaDefinition {
  return getArena(arenaIdFor(state));
}
