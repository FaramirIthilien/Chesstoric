import * as THREE from 'three';

// Efectos visuales del combate: proyectiles, chispas, anillos, auras, rayos, polvo, cúpulas y
// portales. Cada efecto es un objeto 3D con una función que lo actualiza hasta que termina.

interface Effect {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  update(k: number, dt: number): void;
}

const additive = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

export class Effects {
  private list: Effect[] = [];

  constructor(private scene: THREE.Scene) {}

  private add(obj: THREE.Object3D, dur: number, update: Effect['update']): void {
    this.scene.add(obj);
    this.list.push({ obj, t: 0, dur, update });
  }

  update(dt: number): void {
    for (const e of this.list) {
      e.t += dt;
      e.update(Math.min(1, e.t / e.dur), dt);
    }
    const done = this.list.filter((e) => e.t >= e.dur);
    for (const e of done) {
      this.scene.remove(e.obj);
      e.obj.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
    this.list = this.list.filter((e) => e.t < e.dur);
  }

  clear(): void {
    for (const e of this.list) e.t = e.dur;
    this.update(0);
  }

  /** Flecha (arco) u orbe que vuela en arco de `from` a `to`. */
  projectile(from: THREE.Vector3, to: THREE.Vector3, kind: 'arrow' | 'orb', color: number, dur: number): void {
    let obj: THREE.Object3D;
    if (kind === 'arrow') {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 4), new THREE.MeshStandardMaterial({ color: 0x6a4a2a }));
      shaft.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 4), new THREE.MeshStandardMaterial({ color: 0xd0d4dc, metalness: 0.8 }));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.2;
      g.add(shaft, tip);
      obj = g;
    } else {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), additive(color, 0.95)));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), additive(color, 0.3)));
      obj = g;
    }
    const height = from.distanceTo(to) * 0.18;
    const prev = from.clone();
    this.add(obj, dur, (k) => {
      const pos = from.clone().lerp(to, k);
      pos.y += Math.sin(Math.PI * k) * height;
      obj.position.copy(pos);
      if (kind === 'arrow') obj.lookAt(pos.clone().add(pos.clone().sub(prev)));
      prev.copy(pos);
    });
  }

  /** Chispa de impacto que se expande y se apaga. */
  spark(pos: THREE.Vector3, color: number, size = 0.25): void {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), additive(color, 0.9));
    m.position.copy(pos);
    this.add(m, 0.25, (k) => {
      m.scale.setScalar(0.4 + k * 1.2);
      m.rotation.y += 0.3;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
  }

  /** Anillo en el piso que crece (ondas de choque, auras de área). */
  ring(pos: THREE.Vector3, color: number, radius: number, dur = 0.6): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), additive(color, 0.8));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).setY(0.04);
    m.material.side = THREE.DoubleSide;
    this.add(m, dur, (k) => {
      m.scale.setScalar(0.2 + radius * k);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    });
  }

  /** Arco de corte alrededor de una figura (Guadaña del Dragón). */
  slash(pos: THREE.Vector3, color: number, radius: number): void {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.06, 4, 32, Math.PI * 1.5), additive(color, 0.85));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).setY(0.45);
    this.add(m, 0.4, (k) => {
      m.rotation.z = k * Math.PI * 2;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    });
  }

  /** Columna de luz sobre una figura (auras de mejora). */
  pillar(pos: THREE.Vector3, color: number, dur = 0.7): void {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.4, 16, 1, true), additive(color, 0.45));
    (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    m.position.copy(pos).setY(0.7);
    this.add(m, dur, (k) => {
      m.scale.set(1, 0.3 + k, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
    });
  }

  /** Rayo entre dos puntos. */
  beam(from: THREE.Vector3, to: THREE.Vector3, color: number, dur = 0.45): void {
    const len = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6, 1, true), additive(color, 0.9));
    m.position.copy(from).lerp(to, 0.5);
    m.lookAt(to);
    m.rotateX(Math.PI / 2);
    this.add(m, dur, (k) => {
      const s = 1 + Math.sin(k * Math.PI) * 1.5;
      m.scale.set(s, 1, s);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
  }

  /** Partículas que suben (curación, mejoras, papeles de las 95 tesis). */
  burst(pos: THREE.Vector3, color: number, count = 14, spread = 0.35, rise = 0.8, dur = 0.8, size = 0.07): void {
    const geo = new THREE.BufferGeometry();
    const base = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      base.set([Math.cos(a) * r, Math.random() * 0.4, Math.sin(a) * r], i * 3);
      vel.set([Math.cos(a) * spread * 0.6, rise * (0.6 + Math.random() * 0.6), Math.sin(a) * spread * 0.6], i * 3);
    }
    const positions = new Float32Array(base);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.position.copy(pos);
    this.add(pts, dur, (k) => {
      for (let i = 0; i < count * 3; i++) positions[i] = base[i] + vel[i] * k;
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 1 - k;
    });
  }

  /** Polvo al caminar o al cargar. */
  dust(pos: THREE.Vector3): void {
    this.burst(pos.clone().setY(0.05), 0xb09a70, 8, 0.25, 0.25, 0.5, 0.09);
  }

  /** Portal violeta en el piso (destierro de Descartes). */
  portal(pos: THREE.Vector3, dur = 1.2): void {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), additive(0x6a2aa8, 0.7));
    disc.rotation.x = -Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 32), additive(0xc890ff, 0.9));
    rim.rotation.x = Math.PI / 2;
    g.add(disc, rim);
    g.position.copy(pos).setY(0.05);
    this.add(g, dur, (k) => {
      g.rotation.y += 0.08;
      const s = k < 0.2 ? k / 0.2 : k > 0.8 ? (1 - k) / 0.2 : 1;
      g.scale.setScalar(Math.max(0.01, s));
    });
  }

  /** Cúpula (Barcos tortuga). */
  dome(pos: THREE.Vector3, color: number, dur = 1): void {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), additive(color, 0.5));
    m.position.copy(pos).setY(0.02);
    this.add(m, dur, (k) => {
      m.scale.setScalar(k < 0.25 ? k / 0.25 : 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - Math.max(0, (k - 0.6) / 0.4));
    });
  }

  /** Media luna en el piso bajo el objetivo (Cannas). */
  crescent(pos: THREE.Vector3, color: number): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 32, 1, 0, Math.PI), additive(color, 0.8));
    m.material.side = THREE.DoubleSide;
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).setY(0.05);
    this.add(m, 1.2, (k) => {
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      m.rotation.z = k * 0.6;
    });
  }
}
