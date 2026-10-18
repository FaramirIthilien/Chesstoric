# Chesstoric

Auto-battler en el navegador con personajes históricos.

## Requisitos

- Node.js 22.12 o superior (recomendado: 24, ver `.nvmrc`). Vite 7 y Vitest 5 no funcionan con versiones anteriores.
- npm (viene con Node).

## Comandos

```bash
npm install                        # instala dependencias (una sola vez)
npx playwright install chromium    # descarga el navegador para los tests e2e (una sola vez)
npm run dev                        # levanta el juego en http://localhost:5173
npm test                           # corre los tests (Vitest, en modo watch)
npm run test:run                   # corre los tests una sola vez
npm run coverage                   # tests + cobertura de src/core (reporte en coverage/)
npm run e2e                        # tests e2e con Playwright (levanta el juego solo)
npm run build                      # chequea tipos y genera dist/
```

GitHub Actions corre el build, los tests y los tests e2e en cada push y pull request (`.github/workflows/ci.yml`).

## Estructura

```
src/
  main.ts          configuración de Phaser
  core/            reglas del juego en TypeScript puro (sin Phaser)
    data/          personajes y rasgos
  ui/scenes/       escenas de Phaser (solo dibujan el estado de core/)
public/assets/     imágenes y sonidos
tests/             tests de Vitest
e2e/               tests e2e de Playwright
```
