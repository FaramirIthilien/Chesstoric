import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './ui/scenes/BootScene';

// Punto de entrada: solo configura Phaser y registra las escenas.
// La lógica del juego va en src/core/ (sin Phaser).
new Game({
  type: AUTO,
  width: 1280,
  height: 720,
  parent: 'app',
  backgroundColor: '#1d1a16',
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [BootScene],
});
