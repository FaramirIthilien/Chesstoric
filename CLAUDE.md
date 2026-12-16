# CLAUDE.md

Chesstoric: auto-battler en el navegador con personajes históricos.

## Stack

- TypeScript 5.8 (`strict`), Vite 7, Phaser 3 (interfaz) y Three.js (mundo 3D).
- Vitest 5 para tests unitarios (`tests/`), Playwright para tests e2e (`e2e/`).
- Node.js 22.12+ (ver `.nvmrc`).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el juego en http://localhost:5173 |
| `npm run build` | Chequeo de tipos (`tsc`) + build de producción |
| `npm run test:run` | Tests unitarios una vez (`npm test` = modo watch) |
| `npm run coverage` | Tests + cobertura de `src/core` |
| `npm run e2e` | Tests e2e (levanta Vite solo) |

Antes de dar un cambio por terminado: `npm run build`, `npm run test:run` y `npm run e2e` deben pasar. CI (`.github/workflows/ci.yml`) corre lo mismo.

## Estructura y reglas

- `src/core/`: reglas del juego en TypeScript puro. **Nunca importa Phaser.** El estado es data serializable descrita con interfaces; no hay clases.
- `src/core/data/`: datos estáticos (personajes, rasgos, habilidades, bandidos, reglas) con helpers de búsqueda.
- `src/core/combat.ts` (motor de combate), `round.ts` (rondas y economía) y `ai.ts` (IA rival): el azar siempre entra como parámetro `Random`.
- `src/core/data/arenas.ts` + `src/core/arena.ts`: las 10 batallas (terreno por casilla, regla, dificultad) y qué arena toca en cada ronda. `src/ui3d/terrain.ts` las dibuja en 3D.
- `src/core/sandbox.ts`: simulador de combate (armado libre de los dos lados y estadísticas con `runBatch`).
- `src/ui/scenes/`: escenas de Phaser (`PlanningScene`, `CombatScene`, `SimulatorScene`). Solo dibujan el estado de `core/` y llaman a sus funciones. Piezas compartidas en `src/ui/theme.ts`.
- `src/ui3d/`: tablero, banca y personajes en 3D (Three.js), dibujados detrás del canvas de Phaser. Las escenas usan `world()` para proyectar puntos y elegir casillas o figuras con el mouse; `CombatView` anima un combate a partir de sus eventos.
- Texturas, marcos y retratos: `public/assets/art/`, generados con `python3 scripts/art/generate.py` (ver `scripts/art/README.md`).
- `src/main.ts`: solo configura Phaser y registra escenas.
- `tests/units.test.ts` congela el balance del elenco de `docs/DISENO.md`. Si cambiás un personaje a propósito, actualizá el test.

## Convenciones

- Identificadores en inglés; textos, comentarios y títulos de tests en español.
- Términos del juego → código: Lealtad = `loyalty`, Eternidad = `eternity`, Gloria = `glory`, Resiliencia = `resilience`, Retirada = `retreat`, Olvido = `oblivion`, Rango = `rank` (Milicia, Soldado, Élite), Determinación = `resolve`, Tecnología = `tech`.
- Ids y literales de dominio en minúscula, sin tildes, kebab-case (`'guan-yu'`, `'antiguedad'`).
- Named exports, `import type` para tipos, imports relativos sin extensión.
- Detalle completo: [docs/architecture/code-style.md](docs/architecture/code-style.md). Decisiones: `NOTAS.md`. Diseño: `docs/DISENO.md`.

## Flujo de ramas

Los cambios van primero a `Dev`. Pasan a `main` solo después de revisarlos. Cada push a `main` publica el juego en GitHub Pages (`.github/workflows/deploy.yml`).
