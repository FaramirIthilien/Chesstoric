import { Scene, GameObjects } from 'phaser';

const SIZE = 64;

// Escena de prueba de la Fase 0: un cuadrado que rebota de lado a lado.
export class BootScene extends Scene {
  private square!: GameObjects.Rectangle;
  private speed = 300; // píxeles por segundo

  constructor() {
    super('BootScene');
  }

  create(): void {
    this.add.text(40, 40, 'Chesstoric — Fase 0', {
      fontFamily: 'Georgia, serif',
      fontSize: '32px',
      color: '#e8dcc0',
    });

    this.square = this.add.rectangle(640, 360, SIZE, SIZE, 0xc8963e);
  }

  // Phaser llama a update() en cada frame. delta = milisegundos desde el frame anterior.
  update(_time: number, delta: number): void {
    this.square.x += (this.speed * delta) / 1000;

    const minX = SIZE / 2;
    const maxX = this.scale.width - SIZE / 2;

    if (this.square.x >= maxX) {
      this.square.x = maxX;
      this.speed = -Math.abs(this.speed);
    } else if (this.square.x <= minX) {
      this.square.x = minX;
      this.speed = Math.abs(this.speed);
    }
  }
}
