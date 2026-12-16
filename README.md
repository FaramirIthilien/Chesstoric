# Chesstoric

Auto-battler en el navegador con personajes históricos.

## Cómo se juega

1. **Planificación.** Reclutá personajes de la tienda con Lealtad, arrastralos de la banca al tablero
   (entran tantos como tu Eternidad) y vendé arrastrando a la tienda. Tres copias iguales del mismo
   rango se fusionan: Milicia → Soldado → Élite.
2. **Combate.** Tocá "¡A combatir!": los ejércitos pelean solos hasta 30 s. Rondas 1 a 3 contra
   bandidos; desde la 4, contra el rival de IA.
3. **Resultado.** El perdedor recibe daño. Las hazañas llenan la Gloria (se cobra a mano en Lealtad)
   y la Resiliencia (se cobra sola en la próxima victoria). Contra el rival podés elegir la
   **Retirada** (mitad de daño) en la planificación o en los primeros 10 s del combate.
4. Gana quien deja al otro en 0 de vida. El **Olvido** es rendirse.

**Arenas.** Desde la ronda 4 cada combate es una batalla histórica (Cannas, Maratón, Gaugamela, Cinoscéfalos, Teutoburgo, Sekigahara, Trafalgar, Austerlitz, Maipú, Stalingrado) con su terreno (agua, obstáculos, barro, bosque, colinas, ruinas) y una regla propia.

**Simulador de combate.** El botón "Simulador" (arriba a la izquierda) abre un banco de pruebas:
ubicás cualquier personaje o bandido, con el rango que quieras, en los dos lados de la arena, y
mirás el combate o lo corrés 100 veces para ver porcentajes de victoria, duración y sobrevivientes.
También podés copiar tu tablero de la partida a cualquiera de los dos lados. No toca la partida.

Las reglas completas están en [docs/DISENO.md](docs/DISENO.md).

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

## Publicar

`.github/workflows/deploy.yml` publica el juego en GitHub Pages cada vez que cambia `main`.
Hay que activarlo una sola vez en GitHub: **Settings → Pages → Source: GitHub Actions**.
El juego queda en `https://<usuario>.github.io/Chesstoric/`.

## Estructura

```
src/
  main.ts          configuración de Phaser
  core/            reglas del juego en TypeScript puro (sin Phaser)
    data/          personajes, rasgos, habilidades, bandidos y números de las reglas
    board.ts       banca, tablero y fusión de rangos
    shop.ts        tienda, Lealtad y Eternidad
    combat.ts      motor de combate (habilidades, pasivas, sinergias y terreno)
    arena.ts       arena de cada ronda y ubicación según el terreno
    round.ts       rondas, hazañas, Gloria, Resiliencia, Retirada, Olvido e informes
    ai.ts          IA rival
    sandbox.ts     simulador de combate (armado libre y estadísticas)
  ui3d/            mundo 3D con Three.js (detrás de la interfaz de Phaser)
    world.ts       cámara, luces, tablero, banca, proyección y selección con el mouse
    models.ts      modelos low-poly de los personajes (uno por ficha de datos)
    actor.ts       animaciones: quieto, caminar, atacar, habilidad, golpe, esquiva, morir
    effects.ts     proyectiles, chispas, anillos, auras, escudos, polvo y portales
    terrain.ts     terreno 3D de cada arena (agua, rocas, árboles, colinas, ruinas, barcos, clima)
    combatView.ts  convierte los eventos del motor de combate en animaciones
  ui/
    theme.ts       colores, paneles y botones de la interfaz 2D
    scenes/        PlanningScene, CombatScene y SimulatorScene (solo dibujan el estado de core/)
public/assets/art/ texturas, marcos y retratos generados
scripts/art/       generador del arte (Python, ver su README)
tests/             tests de Vitest
e2e/               tests e2e de Playwright
```
