import { describe, expect, it } from 'vitest';
import { UNITS } from '../src/core/data/units';
import { BANDITS } from '../src/core/data/bandits';
import { MODELS, RANK_SCALE, buildFigure } from '../src/ui3d/models';

// Modelos 3D: cada personaje del elenco, cada bandido y el jinete tienen su figura.
describe('modelos 3D', () => {
  const ids = [...UNITS.map((u) => u.id), ...BANDITS.map((b) => b.id), 'jinete'];

  it('hay una ficha de modelo para cada personaje, bandido y el jinete', () => {
    for (const id of ids) expect(MODELS[id], id).toBeDefined();
  });

  it('cada figura se arma con brazos, cabeza y su arma', () => {
    for (const id of ids) {
      const fig = buildFigure(id, 1, false);
      expect(fig.root.children.length, id).toBeGreaterThan(2);
      expect(fig.weapon, id).not.toBeNull();
      expect(fig.height, id).toBeGreaterThan(0.5);
      expect(fig.materials.length, id).toBeGreaterThan(3);
    }
  });

  it('la figura crece con el rango y el alcance sale de los datos', () => {
    expect(RANK_SCALE[1]).toBeLessThan(RANK_SCALE[2]);
    expect(RANK_SCALE[2]).toBeLessThan(RANK_SCALE[3]);
    expect(buildFigure('descartes', 3, true).height).toBeGreaterThan(buildFigure('descartes', 1, true).height);
    expect(buildFigure('lutero', 1, false).range).toBe(3);
    expect(buildFigure('wallace', 1, false).range).toBe(1);
  });
});
