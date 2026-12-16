import * as THREE from 'three';
import type { ArenaDefinition, ArenaTheme, Terrain } from '../core/data/arenas';
import { BOARD_COLS } from '../core/data/rules';
import { ARENA_ROWS } from '../core/combat';

// Terreno 3D de cada arena: tinte del suelo según el tema, y por casilla agua, obstáculos (rocas,
// estacas, mástiles o restos de edificios), barro o nieve, árboles, colinas y ruinas. Algunas arenas
// suman clima: nieve o lluvia que cae. Todo se arma con primitivas, como los personajes.

/** Altura del piso en una colina (las figuras se paran arriba). */
export const HILL_HEIGHT = 0.22;

interface ThemeLook {
  /** Velo de color sobre el pasto del tablero. */
  tint: number;
  tintOpacity: number;
  ground: number; // color de colinas y montículos
  mud: number;
  rock: 'roca' | 'escombro' | 'estaca' | 'mastil';
  weather?: 'nieve' | 'lluvia';
}

const LOOK: Record<ArenaTheme, ThemeLook> = {
  pasto: { tint: 0x000000, tintOpacity: 0, ground: 0x5a7a34, mud: 0x5a4228, rock: 'roca' },
  nieve: { tint: 0xf2f4f8, tintOpacity: 0.72, ground: 0xe8ecf2, mud: 0xf8fbff, rock: 'escombro', weather: 'nieve' },
  trigo: { tint: 0xd8b04a, tintOpacity: 0.35, ground: 0x9a8a40, mud: 0x6a5230, rock: 'roca' },
  pantano: { tint: 0x3a4a22, tintOpacity: 0.25, ground: 0x6a7a3a, mud: 0x3e3a20, rock: 'roca' },
  cubierta: { tint: 0x7a5530, tintOpacity: 1, ground: 0x7a5530, mud: 0x5a3a20, rock: 'mastil' },
  arena: { tint: 0xdcc490, tintOpacity: 0.6, ground: 0xc8ac70, mud: 0x9a7a4a, rock: 'estaca' },
  escarcha: { tint: 0xdfe8f0, tintOpacity: 0.35, ground: 0x8a9a6a, mud: 0xd8e4ee, rock: 'roca' },
  bosque: { tint: 0x16301a, tintOpacity: 0.35, ground: 0x3a5a2a, mud: 0x3e3020, rock: 'roca', weather: 'lluvia' },
  piedra: { tint: 0x8a7a5a, tintOpacity: 0.3, ground: 0x8a7a50, mud: 0x5e4a2e, rock: 'roca' },
  seco: { tint: 0xb89a50, tintOpacity: 0.3, ground: 0x9a8a4a, mud: 0x6a5232, rock: 'roca' },
  lluvia: { tint: 0x2a3a2a, tintOpacity: 0.3, ground: 0x4a6a3a, mud: 0x3a2e1e, rock: 'roca', weather: 'lluvia' },
};

const std = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...opts });

export class TerrainLayer {
  readonly group = new THREE.Group();
  private weather: THREE.Points | null = null;
  private weatherKind: 'nieve' | 'lluvia' | null = null;
  private heights: number[][] = [];
  private woodTexture: THREE.Texture;

  constructor(woodTexture: THREE.Texture) {
    this.woodTexture = woodTexture;
  }

  /** Altura del piso de una casilla (0, o la de la colina). */
  heightAt(row: number, col: number): number {
    return this.heights[row]?.[col] ?? 0;
  }

  build(arena: ArenaDefinition, center: (row: number, col: number) => THREE.Vector3): void {
    this.clear();
    const look = LOOK[arena.theme];
    const rand = seeded(hash(arena.id));
    this.heights = arena.terrain.map((row) => row.map((t) => (t === 'colina' ? HILL_HEIGHT : 0)));

    // Velo del suelo
    if (look.tintOpacity > 0) {
      const mat =
        arena.theme === 'cubierta'
          ? new THREE.MeshStandardMaterial({ map: this.woodTexture, roughness: 0.8 })
          : new THREE.MeshStandardMaterial({ color: look.tint, transparent: true, opacity: look.tintOpacity, roughness: 1, depthWrite: false });
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_COLS, ARENA_ROWS), mat);
      veil.rotation.x = -Math.PI / 2;
      veil.position.y = 0.003;
      veil.receiveShadow = true;
      this.group.add(veil);
      if (arena.theme === 'cubierta') this.addDeckLines();
    }

    for (let row = 0; row < arena.terrain.length; row++) {
      for (let col = 0; col < arena.terrain[row].length; col++) {
        this.addCell(arena.terrain[row][col], center(row, col), look, rand, arena.theme);
      }
    }
    if (arena.theme === 'cubierta') this.addHulls();
    if (look.weather) this.addWeather(look.weather);
  }

  private add(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.group.add(obj);
  }

  private addCell(t: Terrain, c: THREE.Vector3, look: ThemeLook, rand: () => number, theme: ArenaTheme): void {
    switch (t) {
      case 'agua': {
        const sea = theme === 'cubierta';
        const water = new THREE.Mesh(
          new THREE.BoxGeometry(1, 0.04, 1),
          std(sea ? 0x1a3c5c : 0x2a5a86, { roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.92, flatShading: false }),
        );
        water.position.set(c.x, 0.005, c.z);
        water.receiveShadow = true;
        this.group.add(water);
        if (theme === 'nieve' || theme === 'escarcha') {
          const ice = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), std(0xd8ecff, { transparent: true, opacity: 0.45, roughness: 0.1 }));
          ice.rotation.x = -Math.PI / 2;
          ice.position.set(c.x, 0.03, c.z);
          this.group.add(ice);
        }
        break;
      }
      case 'roca':
        this.addObstacle(c, look.rock, rand);
        break;
      case 'barro': {
        const snow = theme === 'nieve' || theme === 'escarcha';
        const patch = new THREE.Mesh(new THREE.CircleGeometry(0.5, 9), std(look.mud, { transparent: !snow, opacity: snow ? 1 : 0.85 }));
        patch.rotation.x = -Math.PI / 2;
        patch.rotation.z = rand() * Math.PI;
        patch.scale.set(1, 0.8 + rand() * 0.2, 1);
        patch.position.set(c.x, 0.008, c.z);
        patch.receiveShadow = true;
        this.group.add(patch);
        for (let i = 0; i < 3; i++) {
          const lump = new THREE.Mesh(new THREE.SphereGeometry(0.07 + rand() * 0.05, 6, 4), std(snow ? 0xffffff : look.mud));
          lump.scale.y = 0.35;
          lump.position.set(c.x + (rand() - 0.5) * 0.7, 0.01, c.z + (rand() - 0.5) * 0.7);
          this.add(lump);
        }
        break;
      }
      case 'bosque':
        for (const [dx, dz] of [[-0.32, -0.3], [0.33, 0.28], [0.3, -0.34]] as const) this.addTree(c.x + dx, c.z + dz, 0.75 + rand() * 0.35);
        break;
      case 'colina': {
        const hill = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, HILL_HEIGHT, 7), std(look.ground));
        hill.position.set(c.x, HILL_HEIGHT / 2, c.z);
        hill.rotation.y = rand() * Math.PI;
        this.add(hill);
        break;
      }
      case 'ruinas': {
        const stone = theme === 'nieve' ? 0x8c8a88 : 0x9a8a72;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28 + rand() * 0.18, 0.12), std(stone));
        wall.position.set(c.x, 0.17, c.z - 0.38);
        wall.rotation.y = (rand() - 0.5) * 0.3;
        this.add(wall);
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.5), std(stone));
        side.position.set(c.x + (rand() > 0.5 ? 0.38 : -0.38), 0.1, c.z - 0.1);
        this.add(side);
        for (let i = 0; i < 4; i++) {
          const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05 + rand() * 0.05, 0), std(stone));
          rubble.position.set(c.x + (rand() - 0.5) * 0.8, 0.03, c.z + (rand() - 0.2) * 0.6);
          this.add(rubble);
        }
        break;
      }
      case 'llano':
        break;
    }
  }

  private addObstacle(c: THREE.Vector3, kind: ThemeLook['rock'], rand: () => number): void {
    if (kind === 'mastil') {
      const g = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.4, 8), std(0x5a3a1c));
      mast.position.y = 1.2;
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), std(0x5a3a1c));
      yard.rotation.z = Math.PI / 2;
      yard.position.y = 1.9;
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), std(0xf0e8d6, { side: THREE.DoubleSide }));
      sail.position.set(0, 1.42, 0.05);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 8), std(0x3a2410));
      base.position.y = 0.06;
      g.add(mast, yard, sail, base);
      g.position.set(c.x, 0, c.z);
      this.add(g);
      return;
    }
    if (kind === 'estaca') {
      for (let i = 0; i < 5; i++) {
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.45, 5), std(0x7a5a32));
        stake.position.set(c.x + (rand() - 0.5) * 0.7, 0.18, c.z + (rand() - 0.5) * 0.7);
        stake.rotation.set((rand() - 0.5) * 0.6, 0, (rand() - 0.5) * 0.6);
        this.add(stake);
      }
      return;
    }
    if (kind === 'escombro') {
      const color = 0x6a6866;
      for (let i = 0; i < 3; i++) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.3 + rand() * 0.3, 0.25 + rand() * 0.45, 0.3 + rand() * 0.2), std(color));
        block.position.set(c.x + (rand() - 0.5) * 0.45, 0.15, c.z + (rand() - 0.5) * 0.45);
        block.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.4);
        this.add(block);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.08), std(0x3a2a20));
      beam.position.set(c.x, 0.45, c.z);
      beam.rotation.set(0.2, rand(), 0.5);
      this.add(beam);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + rand() * 0.16, 0), std(0x7a776e));
      rock.position.set(c.x + (rand() - 0.5) * 0.4, 0.14, c.z + (rand() - 0.5) * 0.4);
      rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      rock.scale.y = 0.75;
      this.add(rock);
    }
  }

  private addTree(x: number, z: number, h: number): void {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.25 * h, 5), std(0x4a3018));
    trunk.position.y = 0.12 * h;
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26 * h - i * 0.05, 0.38 * h, 7), std(i === 1 ? 0x1f4a24 : 0x24572a));
      cone.position.y = 0.3 * h + i * 0.18 * h;
      g.add(cone);
    }
    g.position.set(x, 0, z);
    this.add(g);
  }

  private addDeckLines(): void {
    const mat = std(0x3a2414);
    for (let i = 0; i <= ARENA_ROWS * 2; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(BOARD_COLS, 0.004, 0.015), mat);
      line.position.set(0, 0.006, -ARENA_ROWS / 2 + i * 0.5);
      this.group.add(line);
    }
  }

  /** Cascos de los dos barcos trabados (Trafalgar), a los costados del tablero. */
  private addHulls(): void {
    const wood = std(0x3a2414);
    const trim = std(0xd8b048, { metalness: 0.6, roughness: 0.4 });
    for (const [z0, z1] of [[-4, -0.02], [0.02, 4]] as const) {
      for (const side of [-1, 1]) {
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, z1 - z0), wood);
        hull.position.set(side * (BOARD_COLS / 2 + 0.2), 0.05, (z0 + z1) / 2);
        this.add(hull);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, z1 - z0), trim);
        rail.position.set(side * (BOARD_COLS / 2 + 0.2), 0.34, (z0 + z1) / 2);
        this.add(rail);
      }
    }
  }

  private addWeather(kind: 'nieve' | 'lluvia'): void {
    const count = kind === 'nieve' ? 500 : 700;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 12, Math.random() * 8, (Math.random() - 0.5) * 12], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: kind === 'nieve' ? 0xffffff : 0x9ab4d0,
      size: kind === 'nieve' ? 0.07 : 0.035,
      transparent: true,
      opacity: kind === 'nieve' ? 0.9 : 0.6,
      depthWrite: false,
    });
    this.weather = new THREE.Points(geo, mat);
    this.weatherKind = kind;
    this.group.add(this.weather);
  }

  /** Hace caer la nieve o la lluvia. */
  update(dt: number): void {
    if (!this.weather) return;
    const attr = this.weather.geometry.attributes.position as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    const fall = this.weatherKind === 'nieve' ? 0.7 : 6;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= fall * dt;
      if (this.weatherKind === 'nieve') a[i] += Math.sin(a[i + 1] * 2 + i) * 0.004;
      if (a[i + 1] < 0) a[i + 1] += 8;
    }
    attr.needsUpdate = true;
  }

  clear(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        const m = o.material as THREE.Material & { map?: THREE.Texture | null };
        if (m.map !== this.woodTexture) m.dispose();
      }
    });
    this.group.clear();
    this.weather = null;
    this.weatherKind = null;
    this.heights = [];
  }
}

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
