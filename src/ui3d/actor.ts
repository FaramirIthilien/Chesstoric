import * as THREE from 'three';
import type { Rank } from '../core/types';
import { buildFigure, disposeFigure, type Figure3D } from './models';

// Actor: una figura 3D en el tablero con sus animaciones procedurales.
// La pose se arma de nuevo en cada cuadro: reposo → quieto o caminando → animación puntual
// (ataque, habilidad, golpe, esquiva, muerte, destierro). No hay esqueletos: se rotan los grupos
// de brazos, piernas, cabeza y cuerpo con el pivote en la articulación.

export type OneShot = 'attack' | 'cast' | 'hit' | 'dodge' | 'spin' | 'lunge';

interface Playing {
  kind: OneShot;
  t: number;
  dur: number;
  /** Para 'lunge': hacia dónde (en coordenadas locales, z = adelante). */
  reach?: number;
}

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const pulse = (p: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, p)));

export class Actor {
  readonly id: string;
  readonly defId: string;
  readonly rank: Rank;
  readonly enemy: boolean;
  readonly fig: Figure3D;
  /** Dónde está y hacia dónde va (sobre el tablero, y = 0). */
  readonly target = new THREE.Vector3();
  /** Ángulo hacia donde mira (radianes, 0 = +z). */
  facing = 0;
  /** Velocidad de desplazamiento en unidades por segundo. */
  speed = 2.5;
  moving = false;
  dead = false;
  /** Se terminó de morir: se puede sacar de la escena. */
  gone = false;
  banished = false;
  private playing: Playing | null = null;
  private deathT = 0;
  private banishT = 0;
  private flashT = 0;
  private flashColor = new THREE.Color(1, 0.2, 0.15);
  private glowT = 0;
  private glowColor = new THREE.Color(1, 0.85, 0.4);
  private walkT = Math.random() * 10;
  private idleT = Math.random() * 10;
  private shield: THREE.Mesh;
  private silenceMark: THREE.Mesh;

  constructor(id: string, defId: string, rank: Rank, enemy: boolean) {
    this.id = id;
    this.defId = defId;
    this.rank = rank;
    this.enemy = enemy;
    this.fig = buildFigure(defId, rank, enemy);
    this.fig.root.userData.actorId = id;
    this.fig.root.traverse((o) => (o.userData.actorId = id));
    this.facing = enemy ? 0 : Math.PI;
    this.fig.root.rotation.y = this.facing;
    // Burbuja de escudo y marca de silencio (ocultas hasta que hagan falta)
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffd76a, emissiveIntensity: 0.6, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.shield.position.y = 0.5;
    this.shield.visible = false;
    this.fig.root.add(this.shield);
    this.silenceMark = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.02, 6, 16),
      new THREE.MeshStandardMaterial({ color: 0xb0b0b8, emissive: 0x9090a0, emissiveIntensity: 0.5 }),
    );
    this.silenceMark.rotation.x = Math.PI / 2;
    this.silenceMark.position.y = this.fig.height + 0.15;
    this.silenceMark.visible = false;
    this.fig.root.add(this.silenceMark);
  }

  get root(): THREE.Group {
    return this.fig.root;
  }

  /** Punto sobre la cabeza (para barras de vida y números). */
  topPoint(): THREE.Vector3 {
    return this.root.position.clone().add(new THREE.Vector3(0, this.fig.height + 0.12, 0));
  }

  /** Punto del pecho (de donde salen proyectiles y adonde llegan). */
  chestPoint(): THREE.Vector3 {
    return this.root.position.clone().add(new THREE.Vector3(0, this.fig.height * 0.6, 0));
  }

  place(pos: THREE.Vector3, snap = false): void {
    this.target.copy(pos);
    if (snap) this.root.position.copy(pos);
  }

  /** Mirar hacia un punto (se gira de a poco). */
  lookAt(point: THREE.Vector3): void {
    const dx = point.x - this.root.position.x;
    const dz = point.z - this.root.position.z;
    if (dx * dx + dz * dz > 1e-4) this.facing = Math.atan2(dx, dz);
  }

  play(kind: OneShot, dur: number, reach?: number): void {
    this.playing = { kind, t: 0, dur, reach };
  }

  /** Destello de color (golpe, curación, habilidad). */
  flash(color: number, dur = 0.16): void {
    this.flashColor.set(color);
    this.flashT = dur;
  }

  /** Brillo suave que dura un rato (auras de habilidades). */
  glow(color: number, dur: number): void {
    this.glowColor.set(color);
    this.glowT = Math.max(this.glowT, dur);
  }

  die(): void {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    for (const m of this.fig.materials) {
      m.transparent = true;
    }
  }

  setBanished(value: boolean): void {
    this.banished = value;
  }

  setShield(amount: number, maxHp: number): void {
    this.shield.visible = amount > 0 && !this.dead;
    const s = 0.85 + Math.min(0.35, amount / Math.max(1, maxHp));
    this.shield.scale.setScalar(s);
  }

  setSilenced(value: boolean): void {
    this.silenceMark.visible = value && !this.dead;
  }

  update(dt: number): void {
    const f = this.fig;
    const root = this.root;

    // Desplazamiento a velocidad constante
    const delta = this.target.clone().sub(root.position);
    delta.y = 0;
    const dist = delta.length();
    this.moving = dist > 0.02 && !this.dead;
    if (this.moving) {
      const step = Math.min(dist, this.speed * dt);
      root.position.addScaledVector(delta.normalize(), step);
      this.facing = Math.atan2(delta.x, delta.z);
    } else {
      root.position.x = this.target.x;
      root.position.z = this.target.z;
    }
    // Sube y baja con el terreno (colinas)
    root.position.y += (this.target.y - root.position.y) * Math.min(1, dt * 10);
    // Giro suave hacia donde mira
    let turn = this.facing - root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += turn * Math.min(1, dt * 10);

    // Pose de reposo
    f.body.position.set(0, 0, 0);
    f.body.rotation.set(0, 0, 0);
    f.head.rotation.set(0, 0, 0);
    f.armL.rotation.set(-0.25, 0, -0.12);
    f.armR.rotation.set(-0.45, 0, 0.12);
    if (f.legL) f.legL.rotation.set(0, 0, 0);
    if (f.legR) f.legR.rotation.set(0, 0, 0);

    if (this.moving) {
      this.walkT += dt * 11;
      const s = Math.sin(this.walkT);
      f.body.position.y = Math.abs(Math.cos(this.walkT)) * 0.035;
      if (f.legL) f.legL.rotation.x = s * 0.6;
      if (f.legR) f.legR.rotation.x = -s * 0.6;
      f.armL.rotation.x = -0.25 - s * 0.5;
      f.armR.rotation.x = -0.45 + s * 0.35;
      f.body.rotation.x = 0.08;
    } else {
      this.idleT += dt;
      f.body.position.y = Math.sin(this.idleT * 2.2) * 0.008;
      f.armL.rotation.x += Math.sin(this.idleT * 2.2) * 0.04;
      f.head.rotation.y = Math.sin(this.idleT * 0.7) * 0.12;
    }

    // Animación puntual
    const p = this.playing;
    if (p && !this.dead) {
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      switch (p.kind) {
        case 'attack': {
          if (f.weapon === 'bow') {
            f.armL.rotation.x = -1.55 * pulse(k * 1.2);
            f.armR.rotation.x = -1.4 * pulse(k * 1.2);
            f.armR.rotation.z = 0.12 + 0.6 * pulse(k * 1.2);
          } else if (f.range >= 3) {
            f.armR.rotation.x = -0.45 - 1.6 * pulse(k);
            f.body.rotation.x = 0.12 * pulse(k);
          } else {
            const up = k < 0.4 ? ease(k / 0.4) : 1 - ease((k - 0.4) / 0.6);
            f.armR.rotation.x = k < 0.4 ? -0.45 - 2.3 * up : -0.3 - 2.45 * up;
            if (f.weapon === 'two-swords') f.armL.rotation.x = f.armR.rotation.x;
            f.body.position.z = 0.16 * pulse(k);
            f.body.rotation.x = 0.18 * pulse(k);
          }
          break;
        }
        case 'cast': {
          const up = pulse(k);
          f.armL.rotation.x = -0.25 - 2.5 * up;
          f.armR.rotation.x = -0.45 - 2.4 * up;
          f.armL.rotation.z = -0.12 - 0.4 * up;
          f.armR.rotation.z = 0.12 + 0.4 * up;
          f.body.position.y += 0.08 * up;
          f.head.rotation.x = -0.25 * up;
          break;
        }
        case 'spin':
          f.body.rotation.y = Math.PI * 2 * ease(k);
          f.armR.rotation.x = -1.6;
          f.armR.rotation.z = 1.2;
          break;
        case 'lunge':
          f.body.position.z = (p.reach ?? 0.6) * pulse(k);
          f.body.rotation.x = 0.25 * pulse(k);
          f.armR.rotation.x = -1.7 * pulse(k);
          break;
        case 'hit':
          f.body.position.z = -0.07 * pulse(k);
          f.body.rotation.x = -0.12 * pulse(k);
          break;
        case 'dodge':
          f.body.position.x = 0.2 * pulse(k);
          f.body.rotation.z = -0.25 * pulse(k);
          break;
      }
      if (p.t >= p.dur) this.playing = null;
    }

    // Muerte: cae hacia atrás, se hunde y se desvanece
    if (this.dead) {
      this.deathT += dt;
      const k = Math.min(1, this.deathT / 0.9);
      f.body.rotation.x = -Math.PI / 2 * ease(Math.min(1, k * 1.6));
      f.body.position.y = 0.06 * Math.min(1, k * 1.6) - Math.max(0, k - 0.55) * 0.6;
      for (const m of f.materials) m.opacity = 1 - Math.max(0, (k - 0.5) / 0.5);
      (f.ring.material as THREE.MeshStandardMaterial).opacity = 1 - k;
      (f.ring.material as THREE.MeshStandardMaterial).transparent = true;
      if (k >= 1) this.gone = true;
    }

    // Destierro: se hunde en el piso y queda casi invisible
    const goal = this.banished ? 1 : 0;
    this.banishT += Math.sign(goal - this.banishT) * Math.min(Math.abs(goal - this.banishT), dt * 3);
    if (this.banishT > 0) {
      f.body.position.y -= this.banishT * 0.9;
      root.visible = this.banishT < 0.98;
    } else {
      root.visible = true;
    }

    // Destellos y brillos
    this.flashT = Math.max(0, this.flashT - dt);
    this.glowT = Math.max(0, this.glowT - dt);
    const flash = this.flashT > 0 ? Math.min(1, this.flashT / 0.08) : 0;
    const glow = this.glowT > 0 ? 0.16 + 0.07 * Math.sin(this.idleT * 8) : 0;
    for (const m of f.materials) {
      if (flash > 0) m.emissive.copy(this.flashColor).multiplyScalar(0.9 * flash);
      else if (glow > 0) m.emissive.copy(this.glowColor).multiplyScalar(glow);
      else m.emissive.setRGB(0, 0, 0);
    }
  }

  dispose(): void {
    disposeFigure(this.fig);
    this.shield.geometry.dispose();
    (this.shield.material as THREE.Material).dispose();
    this.silenceMark.geometry.dispose();
    (this.silenceMark.material as THREE.Material).dispose();
  }
}
