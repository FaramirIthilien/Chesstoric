import { describe, expect, it } from 'vitest';
import { ARENA_VIEW, PLANNING_VIEW } from '../src/ui/layout';

// La perspectiva de los tableros: cada casilla se encuentra de vuelta desde su centro en pantalla.
describe('tableros en perspectiva', () => {
  for (const [name, view] of [['planificación', PLANNING_VIEW], ['arena', ARENA_VIEW]] as const) {
    it(`${name}: el centro de cada casilla cae en esa casilla`, () => {
      for (let row = 0; row < view.rows; row++) {
        for (let col = 0; col < view.cols; col++) {
          const p = view.cellCenter(row, col);
          expect(view.cellAt(p.x, p.y)).toEqual({ row, col });
        }
      }
    });

    it(`${name}: las filas del fondo se ven más chicas y fuera del tablero no hay casilla`, () => {
      expect(view.scaleAt(0)).toBeLessThan(view.scaleAt(view.rows - 1));
      expect(view.scaleAt(view.rows - 1)).toBeCloseTo(1);
      expect(view.cellAt(5, 5)).toBeNull();
    });
  }
});
