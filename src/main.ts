import { AUTO, Game, Scale } from 'phaser';
import { PlanningScene } from './ui/scenes/PlanningScene';
import { CombatScene } from './ui/scenes/CombatScene';
import { SimulatorScene } from './ui/scenes/SimulatorScene';

// Punto de entrada: solo configura Phaser y registra las escenas.
// La lógica del juego va en src/core/ (sin Phaser).
const game = new Game({
  type: AUTO,
  width: 1280,
  height: 720,
  parent: 'app',
  backgroundColor: '#1d1a16',
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [PlanningScene, CombatScene, SimulatorScene],
});

// Solo en desarrollo: deja el juego a mano para los tests e2e y para inspeccionar desde la consola.
if (import.meta.env.DEV) {
  (window as unknown as { chesstoric: Game }).chesstoric = game;
}
