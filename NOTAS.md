# Notas

## Decisiones
- 2026-10-18 · Fase 0: stack TypeScript + Vite + Phaser 3 + Vitest. `strict: true` desde el día 1.
- `core/` nunca importa Phaser. La UI llama a funciones de `core/` y redibuja desde el estado.

## Ideas para después
- 
- 2026-10-18 · Fase 2: nombres en el código → Gloria = `glory`, Determinación = `resolve`, Tecnología = `tech`.
- Stats base = costo × rol principal × era (fórmula comentada en `src/core/data/units.ts`). Isabel: 110 de Determinación.
- 2026-12-15 · Diseño v1.4: la moneda pasa a ser Lealtad (`loyalty`) y los niveles, Eternidad (`eternity`). Se saca el interés de TFT: la economía extra sale de Gloria (`glory`, hazañas de dominio, se cobra a mano) y Resiliencia (`resilience`, hazañas de superación, se cobra en la Revancha), con multiplicador por puesto. Retirada por combate y Olvido como rendición del jugador (la 4.ª Retirada seguida también es Olvido).
- 2026-12-15 · Fase 3: las acciones de la tienda siguen el patrón `canX(state) → motivo | null` + `x(state)` que tira Error si no se puede; la UI pregunta primero y muestra el motivo. El azar se pasa como parámetro (`Random`). Las cartas en la tienda salen del pool y vuelven al refrescar o vender. Con la banca llena se puede reclutar solo si la compra completa una fusión. En desarrollo, `window.chesstoric` expone el juego para los e2e.
- 2026-12-15 · Diseño v1.5: las estrellas pasan a ser rangos de tropa, Milicia → Soldado → Élite (`rank` 1 a 3). Se muestran como categoría ("de Milicia", "Soldado", "de Élite") y con galones en las fichas. Descartados: rangos distintos por origen, "Regular" y "Efectivo" (doble sentido) y "Miliciano" (cercano a "milico", despectivo en la región).
- Los tests de `tests/units.test.ts` congelan el balance del elenco: si cambiás un personaje a propósito, actualizá el test.
