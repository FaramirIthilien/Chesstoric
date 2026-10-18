import { describe, expect, it } from 'vitest';

// Test de humo: solo confirma que Vitest corre.
// En la Fase 2 se reemplaza por los tests de datos (units.test.ts).
describe('entorno de tests', () => {
  it('Vitest funciona', () => {
    expect(1 + 1).toBe(2);
  });
});
