# Chesstoric

Auto-battler en el navegador con personajes históricos.

## Comandos

```bash
npm install     # instala dependencias (una sola vez)
npm run dev     # levanta el juego en http://localhost:5173
npm test        # corre los tests (Vitest, en modo watch)
npm run build   # chequea tipos y genera dist/
```

## Estructura

```
src/
  main.ts          configuración de Phaser
  core/            reglas del juego en TypeScript puro (sin Phaser)
    data/          personajes y rasgos
  ui/scenes/       escenas de Phaser (solo dibujan el estado de core/)
public/assets/     imágenes y sonidos
tests/             tests de Vitest
```
