// Números de las habilidades (docs/DISENO.md, Elenco). Balancear = editar acá.
//
// - Daño, curación y escudos escalan con el rango (× 1 / 1.8 / 3.2, igual que vida y ataque)
//   y con la Tecnología (+1% por punto). Las duraciones no escalan.
// - "Cercanos" = a 2 casillas o menos (distancia de rey: las diagonales cuentan 1).

/** Radio de "cercanos" para las habilidades. */
export const NEAR_RADIUS = 2;

export const ABILITY_VALUES = {
  /** Guan Yu: golpe en arco a los enemigos adyacentes. */
  'guadana-dragon': { damage: 170 },
  /** Aníbal: los aliados cercanos van contra su objetivo y le hacen más daño. */
  'media-luna': { bonus: 0.3, duration: 3 },
  /** Isabel: convierte al Oriental más cercano; si no hay, cura al aliado con menos vida. */
  'vasallos-corona': { duration: 3, healPct: 0.15 },
  /** Wallace: atrae a los enemigos cercanos y gana armadura. */
  'corazon-valiente': { armor: 30, duration: 3 },
  /** Juana: escudo a los aliados cercanos. */
  estandarte: { shield: 160, duration: 4 },
  /** Confucio: los enemigos cercanos hacen menos daño. */
  armonia: { reduction: 0.3, duration: 3 },
  /** Musashi: ataca dos veces. */
  'dos-espadas': { duration: 4 },
  /** Saladino: golpe fuerte al objetivo. */
  carga: { damage: 300 },
  /** Yi Sun-sin: escudo a las dos filas de atrás. */
  'barcos-tortuga': { shield: 200, duration: 4 },
  /** Lutero: quita escudos y mejoras y silencia a los enemigos cercanos. */
  '95-tesis': { silence: 2 },
  /** Boudica: atraviesa la línea enemiga en su columna (y las dos vecinas). */
  'carro-guerra': { damage: 240 },
  /** César: todos los aliados hacen más daño. */
  'veni-vidi-vici': { bonus: 0.3, duration: 4 },
  /** Solimán: armadura y velocidad de ataque para todos los aliados. */
  legislador: { armor: 20, speed: 20, duration: 4 },
  /** Gengis Kan: invoca jinetes temporales (vida y ataque escalan con su rango). */
  horda: { count: 2, hp: 420, attack: 45, duration: 10 },
  /** Descartes: destierra a los 2 enemigos con más ataque. */
  'pienso-existo': { count: 2, duration: 3 },
} as const;

/** Valores de las pasivas que se aplican en combate. */
export const PASSIVE_VALUES = {
  /** Guan Yu: umbral de vida del aliado, bonus de daño y duración. */
  juramento: { threshold: 0.3, bonus: 0.2, duration: 4 },
  /** Aníbal: Determinación inicial si arranca en una columna lateral. */
  cruceAlpes: 30,
  /** Wallace: umbral de vida y % de velocidad de ataque. */
  libertad: { threshold: 0.5, speed: 25 },
  /** Juana: Determinación para todos los aliados al morir. */
  martir: 20,
  /** Confucio (adyacentes) y Solimán (Sabios): Determinación por segundo. No se suman. */
  maestro: 2,
  /** Musashi: % de su vida al derrotar a un enemigo. */
  invicto: 0.15,
  /** Saladino: % de vida para el aliado más herido al derrotar a un enemigo. */
  caballerosidad: 0.1,
  /** Yi Sun-sin: reducción de daño si su equipo tiene menos unidades vivas. */
  myeongnyang: 0.15,
  /** Boudica: daño por aliado caído y máximo. */
  venganza: { perDeath: 0.05, max: 0.25 },
  /** César: armadura para los aliados de su fila. */
  disciplina: 10,
  /** Gengis Kan: % de velocidad de ataque por enemigo caído. */
  granKan: 5,
} as const;
