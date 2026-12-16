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
- 2026-12-16 · Fase 4: el combate es data plana que avanza con `stepCombat(combat, random)` en pasos de 0.05 s; `simulateCombat` lo corre entero (tests, IA y las rondas del rival contra bandidos). La arena es de 8 × 7: el rival arriba (girado 180°) y el jugador abajo, con la fila 0 de cada lado adelante. Distancia de rey (las diagonales cuentan 1). Los lados se turnan para actuar primero en cada paso.
- 2026-12-16 · Ritmo de combate: `COMBAT_PACE = 1.6` multiplica todo el daño. Sin él, 1 de cada 4 combates llegaba a los 30 s; con él, la mediana es ~16 s, ~6% de empates y ~10% de victorias fulminantes (simulando partidas IA contra IA).
- 2026-12-16 · Números de habilidades y pasivas en `src/core/data/abilities.ts`. Daño, curación y escudos escalan con el rango (× 1 / 1.8 / 3.2) y con la Tecnología; las duraciones no.
- 2026-12-16 · La vida de Antigüedad se suma al empezar el combate y no se recalcula con el destierro (el resto de las sinergias sí). Los jinetes de la Horda no cuentan para sinergias, hazañas ni daño al jugador.
- 2026-12-16 · Fase 5: si se acaba el tiempo es empate y cuenta como derrota para los dos (daño, racha y hazañas de derrota). El daño base sube +1 cada 5 rondas (2, 3 en la ronda 6, 4 en la 11…). El multiplicador por puesto usa la vida después del daño de la ronda.
- 2026-12-16 · El rival comparte el pool. Las funciones de la tienda sirven para los dos con `withSide(state, 'rival', fn)`, que intercambia `player` y `rival`.
- 2026-12-16 · Fase 6: la IA cobra la Gloria desde 3, sube de Eternidad según la ronda, junta copias, prefiere rasgos compartidos y ubica cuerpo a cuerpo adelante y a distancia atrás. Recibe los informes de Genio militar igual que el jugador, pero todavía no los usa para decidir.
- 2026-12-16 · Música y sonido: quedan para más adelante (decisión de Mateo).
- 2026-12-16 · Simulador de combate (`core/sandbox.ts` + `SimulatorScene`): armado libre de los dos lados sin tienda, pool ni límite de Eternidad. Mirar un combate reutiliza `CombatScene` en modo simulador (sin partida: no hay Retirada ni cierre de ronda). "Simular 100 veces" usa `runBatch` para balancear.
- 2026-12-16 · Arte v1: estilo fantasía clásica (marcos dorados, cuero, madera, pasto) con vista de pájaro en perspectiva, como TFT. Todo se genera con `scripts/art/generate.py` (cairo + OpenCV) y los PNG se suben al repo. Los tableros son trapecios con homografía; las esquinas viven en `src/ui/layout.json` y las comparten la UI y el generador. Las unidades son figuras: base dorada + medallón con retrato + aro del costo (rojo si son enemigas) + galones en la base. Los retratos son interpretaciones estilizadas y originales; se pueden reemplazar por arte a mano con el mismo nombre y tamaño.
- 2026-12-16 · Los tests e2e ya no tienen coordenadas fijas del tablero: le piden a la escena `screenPoint`, `arenaPoint`, `palettePoint` y `rankPoint`.
