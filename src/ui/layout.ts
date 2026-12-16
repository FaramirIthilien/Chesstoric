import layout from './layout.json';

// Tableros vistos en perspectiva (vista de pájaro inclinada, como en TFT).
// Cada tablero es un rectángulo de casillas proyectado sobre un trapecio de la pantalla con una
// homografía: las filas del fondo se ven más chicas y las del frente más grandes.
// Las esquinas están en layout.json, que también usa el generador de arte (scripts/art).
// Este módulo no importa Phaser, así lo pueden usar las escenas y los tests.

type Pt = readonly number[];

export interface Point {
  x: number;
  y: number;
}

interface QuadSpec {
  cols: number;
  rows: number;
  tl: Pt;
  tr: Pt;
  br: Pt;
  bl: Pt;
}

export interface BoardView {
  cols: number;
  rows: number;
  /** Punto de pantalla para coordenadas del tablero en casillas (u = columna, v = fila, decimales). */
  toScreen(u: number, v: number): Point;
  /** Centro de una casilla. */
  cellCenter(row: number, col: number): Point;
  /** Las 4 esquinas de una casilla en pantalla (para resaltarla). */
  cellCorners(row: number, col: number): Point[];
  /** Casilla bajo un punto de pantalla, o null si cae fuera del tablero. */
  cellAt(x: number, y: number): { row: number; col: number } | null;
  /** Escala de las figuras en una fila (1 = fila del frente de la pantalla). */
  scaleAt(row: number): number;
}

type Matrix = [number, number, number, number, number, number, number, number, number];

/** Homografía del cuadrado unidad (u, v en [0, 1]) al cuadrilátero tl, tr, br, bl. */
function squareToQuad(q: QuadSpec): Matrix {
  const [x0, y0] = q.tl;
  const [x1, y1] = q.tr;
  const [x2, y2] = q.br;
  const [x3, y3] = q.bl;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function invert(m: Matrix): Matrix {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
}

function apply(m: Matrix, x: number, y: number): Point {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

function makeView(spec: QuadSpec): BoardView {
  const m = squareToQuad(spec);
  const inv = invert(m);
  const { cols, rows } = spec;
  const toScreen = (u: number, v: number) => apply(m, u / cols, v / rows);
  const width = (v: number) => toScreen(cols, v).x - toScreen(0, v).x;
  const front = width(rows - 0.5);
  return {
    cols,
    rows,
    toScreen,
    cellCenter: (row, col) => toScreen(col + 0.5, row + 0.5),
    cellCorners: (row, col) => [toScreen(col, row), toScreen(col + 1, row), toScreen(col + 1, row + 1), toScreen(col, row + 1)],
    cellAt(x, y) {
      const p = apply(inv, x, y);
      const col = Math.floor(p.x * cols);
      const row = Math.floor(p.y * rows);
      if (p.x < 0 || p.y < 0 || col >= cols || row >= rows) return null;
      return { row, col };
    },
    scaleAt: (row) => width(row + 0.5) / front,
  };
}

/** Tablero del jugador en la planificación (4 × 7, fila 0 = adelante, arriba en pantalla). */
export const PLANNING_VIEW = makeView(layout.planning as QuadSpec);
/** Arena de combate (8 × 7): el rival en las filas 0 a 3 y el jugador en las 4 a 7. */
export const ARENA_VIEW = makeView(layout.arena as QuadSpec);
