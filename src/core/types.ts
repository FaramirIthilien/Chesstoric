// Tipos del juego. Todo el estado es datos planos (sin clases de Phaser),
// así se puede guardar como JSON, testear y, más adelante, mandar por red.
//
// Vocabulario del juego → nombre en el código:
//   Lealtad       → loyalty    (moneda)
//   Eternidad     → eternity   (nivel del jugador)
//   Gloria        → glory      (medidor de hazañas de dominio; se cobra en Lealtad)
//   Resiliencia   → resilience (medidor de hazañas de superación; se cobra en la Revancha)
//   Retirada      → retreat    (rendirse en un combate)
//   Olvido        → oblivion   (rendirse como jugador; también la 4.ª Retirada seguida)
//   Rango         → rank       (Milicia, Soldado, Élite; reemplaza a las estrellas)
//   Determinación → resolve    (recurso de las habilidades, el "maná")
//   Tecnología    → tech     (potencia las habilidades: +1% por punto)

export type Era = 'antiguedad' | 'medieval' | 'moderna';
export type Role = 'heroe' | 'guerrero' | 'sabio' | 'genio';
/** Mítico cuenta a la vez como Oriental y como Occidental. */
export type Origin = 'oriental' | 'occidental' | 'mitico';
export type Cost = 1 | 2 | 3 | 4 | 5;
/** Rango de una unidad: 1 = Milicia, 2 = Soldado, 3 = Élite. 3 iguales se fusionan en el siguiente. */
export type Rank = 1 | 2 | 3;

export type PassiveKind = 'dano' | 'defensa' | 'soporte' | 'sosten' | 'tactica' | 'economia';

export interface Stats {
  maxHp: number;
  attack: number;
  attackSpeed: number; // ataques por segundo
  range: number; // en casillas (1 = cuerpo a cuerpo)
  armor: number;
  maxResolve: number; // Determinación necesaria para lanzar la habilidad
  startResolve: number; // Determinación con la que empieza el combate
}

export interface TextEntry {
  id: string;
  name: string;
  text: string;
}

export interface PassiveEntry extends TextEntry {
  kind: PassiveKind;
}

/** Plantilla fija de un personaje (como un Custom Metadata Type). Nunca cambia en la partida. */
export interface UnitDefinition {
  id: string; // 'guan-yu'
  name: string;
  cost: Cost;
  era: Era;
  roles: readonly [Role, Role];
  origin: Origin;
  baseStats: Stats;
  ability: TextEntry;
  passive: PassiveEntry;
  /** Dato histórico breve y honesto para el tooltip (Gengis Kan, Isabel la Católica, Lutero). */
  note?: string;
}

export type Position = { row: number; col: number } | { bench: number };

/** Una copia concreta de un personaje en la banca o el tablero (como un registro). */
export interface UnitInstance {
  instanceId: string;
  defId: string;
  rank: Rank;
  position: Position;
}

export interface PlayerState {
  hp: number;
  /** Moneda: reclutar, refrescar y comprar XP. */
  loyalty: number;
  /** Nivel del jugador (I a VIII). Define cuántas unidades entran en el tablero. */
  eternity: number;
  xp: number;
  /** Gloria sin cobrar. Se convierte en Lealtad con "Cobrar Gloria". */
  glory: number;
  /** Resiliencia acumulada. Se cobra sola en la próxima victoria (Revancha). */
  resilience: number;
  /** Refrescos de tienda gratis (Revancha y recompensa de honor). */
  freeRerolls: number;
  bench: (UnitInstance | null)[]; // 9 lugares
  board: UnitInstance[];
  shop: (string | null)[]; // 5 defIds
  winStreak: number;
  lossStreak: number;
  /** Retiradas seguidas. Con 3 hay aviso; la 4.ª es Olvido. Vuelve a 0 al pelear hasta el final. */
  retreatStreak: number;
  /** Rondas ganadas con Isabel la Católica en el tablero (su pasiva da Lealtad cada 3). */
  isabelWins: number;
  /** Copia del último tablero rival visto en combate, para los informes de Genio militar. */
  lastSeenEnemyBoard: UnitInstance[] | null;
  /** Copia de todas las unidades del rival (banca y tablero) en ese combate, para la Inteligencia. */
  lastSeenEnemyRoster: UnitInstance[] | null;
}

/** Copias que quedan en el pool compartido, por id de personaje. */
export type Pool = Record<string, number>;

/** Cómo terminó la ronda para un jugador. 'draw' = se acabó el tiempo (cuenta como derrota). */
export type RoundResult = 'win' | 'loss' | 'draw' | 'retreat';

/** Una hazaña lograda en la ronda (Gloria o Resiliencia), antes del multiplicador por puesto. */
export interface Feat {
  id: string;
  name: string;
  points: number;
}

/** Lo que le pasó a un jugador en la ronda, para mostrarlo en pantalla. */
export interface RoundSideReport {
  result: RoundResult;
  damageTaken: number;
  gloryFeats: Feat[];
  resilienceFeats: Feat[];
  /** Gloria y Resiliencia sumadas, ya con el multiplicador por puesto. */
  gloryGained: number;
  resilienceGained: number;
  /** Gloria perdida (la mitad al perder peleando, toda al retirarse). */
  gloryLost: number;
  /** Revancha: XP y refrescos que dio la Resiliencia al cobrarse sola. */
  revenge: { xp: number; rerolls: number } | null;
  /** Recompensa de honor: 1 refresco gratis por perder peleando contra el rival. */
  honor: boolean;
  /** Lealtad de la pasiva de Isabel la Católica. */
  isabelBonus: number;
  income: number;
  /** Llegó al Olvido por la 4.ª Retirada seguida. */
  oblivion: boolean;
}

export interface RoundReport {
  round: number;
  /** Arena donde se peleó (id). */
  arena: string;
  vsBandits: boolean;
  /** Segundos que duró el combate (0 si hubo Retirada antes de empezar). */
  time: number;
  player: RoundSideReport;
  rival: RoundSideReport;
}

/** Estado completo de la partida. Datos planos: se puede guardar como JSON. */
export interface GameState {
  round: number;
  pool: Pool;
  player: PlayerState;
  /** El rival de IA. Comparte el pool con el jugador. */
  rival: PlayerState;
  /** Contador para generar instanceId únicos y deterministas ('u1', 'u2'…). */
  nextInstanceId: number;
  /** Ganador de la partida, o null mientras se juega. */
  winner: 'player' | 'rival' | null;
  /** Orden de las 10 batallas (ids de arena) para las rondas contra el rival. */
  arenaOrder: string[];
  /** Cómo terminó la ronda anterior (null en la primera). */
  lastRound: RoundReport | null;
}

/** Fuente de azar: devuelve un número en [0, 1). Se pasa como parámetro para poder testear. */
export type Random = () => number;
