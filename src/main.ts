import { AUTO, Game, Scale } from 'phaser';
import { PlanningScene } from './ui/scenes/PlanningScene';
import { CombatScene } from './ui/scenes/CombatScene';
import { SimulatorScene } from './ui/scenes/SimulatorScene';
import { createWorld } from './ui3d/world';

// Punto de entrada: configura Phaser (la interfaz, con fondo transparente) y crea el mundo 3D
// (tablero y figuras con Three.js), que se dibuja justo detrás. La lógica va en src/core/.
const game = new Game({
  type: AUTO,
  width: 1280,
  height: 720,
  parent: 'app',
  transparent: true,
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  callbacks: {
    postBoot: (booted) => {
      const world = createWorld(document.getElementById('app')!, booted.canvas);
      booted.events.on('postrender', () => world.tick());
    },
  },
  scene: [PlanningScene, CombatScene, SimulatorScene],
});

// Solo en desarrollo: deja el juego a mano para los tests e2e y para inspeccionar desde la consola.
if (import.meta.env.DEV) {
  (window as unknown as { chesstoric: Game }).chesstoric = game;
}
