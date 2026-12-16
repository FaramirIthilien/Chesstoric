import * as THREE from 'three';
import type { Rank } from '../core/types';
import { BENCH_SIZE, BOARD_COLS } from '../core/data/rules';
import { ARENA_ROWS } from '../core/combat';
import { Actor } from './actor';
import { Effects } from './effects';
import { TerrainLayer } from './terrain';
import { DEFAULT_ARENA, getArena, type ArenaDefinition } from '../core/data/arenas';

// Mundo 3D (Three.js): tablero, banca, luces, cámara y figuras. Se dibuja en su propio canvas,
// justo detrás del canvas de Phaser (que es transparente y lleva la interfaz). Los dos tienen la
// misma posición y tamaño en pantalla, y las escenas de Phaser hablan con el mundo en coordenadas
// del juego (1280 × 720): proyectar un punto 3D, o encontrar la casilla bajo el puntero.
//
// Coordenadas: una casilla mide 1. La arena va de x = −3.5 a 3.5 (columnas) y de z = −4 a 4
// (filas: la 0, del rival, al fondo; la 7, del jugador, adelante). La banca está delante, en z = 5.

export const GAME_W = 1280;
export const GAME_H = 720;
const BENCH_Z = 5.05;
const BENCH_STEP = 0.95;

export type BoardSpot = { row: number; col: number } | { bench: number };

/** Encuadres de cámara: la planificación muestra también la banca; la arena, solo el tablero. */
const VIEWS = {
  planning: { pos: new THREE.Vector3(0, 16, 13), look: new THREE.Vector3(0, 0, 2.3) },
  arena: { pos: new THREE.Vector3(0, 14.5, 10.8), look: new THREE.Vector3(0, 0, 0.9) },
} as const;
export type ViewName = keyof typeof VIEWS;

export interface Point {
  x: number;
  y: number;
}

export class World3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly effects: Effects;
  readonly actors = new Map<string, Actor>();
  /** Multiplica el tiempo de animaciones y efectos (velocidad del combate). */
  timeScale = 1;
  private bench = new THREE.Group();
  private terrain: TerrainLayer;
  private arenaId = '';
  private highlightMesh: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private canvas: HTMLCanvasElement;
  private last = performance.now();
  private look = VIEWS.planning.look.clone();
  private view: ViewName = 'planning';
  private viewT = 1;
  private fromPos = new THREE.Vector3();
  private fromLook = new THREE.Vector3();

  constructor(private parent: HTMLElement, private overlay: HTMLCanvasElement) {
    // En navegadores automatizados (tests e2e, sin placa de video) se dibuja en calidad baja.
    const low = navigator.webdriver === true;
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !low;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'world3d';
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none', zIndex: '0' });
    overlay.style.position = 'relative';
    overlay.style.zIndex = '1';
    parent.style.position = 'relative';
    parent.insertBefore(this.canvas, parent.firstChild);

    this.camera = new THREE.PerspectiveCamera(30, GAME_W / GAME_H, 0.1, 100);
    this.camera.position.copy(VIEWS.planning.pos);
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();

    this.effects = new Effects(this.scene);
    this.buildLights();
    this.buildBoard();
    this.buildBench();
    this.terrain = new TerrainLayer(this.texture('assets/art/wood.png', 3));
    this.scene.add(this.terrain.group);
    this.setArena(getArena(DEFAULT_ARENA));
    this.highlightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.94),
      new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.highlightMesh.rotation.x = -Math.PI / 2;
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    new THREE.TextureLoader().load('assets/art/background.png', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = tex;
    });
    this.scene.background = new THREE.Color(0x1d1a16);

    this.syncSize();
    new ResizeObserver(() => this.syncSize()).observe(overlay);
    window.addEventListener('resize', () => this.syncSize());
  }

  // ── Construcción ──────────────────────────────────────────────────

  private texture(path: string, repeat = 1): THREE.Texture {
    const tex = new THREE.TextureLoader().load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 8;
    return tex;
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a2a1c, 1.1));
    const sun = new THREE.DirectionalLight(0xffe6c0, 2.2);
    sun.position.set(-5, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -7;
    s.right = 7;
    s.top = 8;
    s.bottom = -8;
    s.near = 1;
    s.far = 30;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9ab4ff, 0.5);
    rim.position.set(6, 5, -8);
    this.scene.add(rim);
  }

  private buildBoard(): void {
    const top = new THREE.MeshStandardMaterial({ map: this.texture('assets/art/board.png'), roughness: 0.95 });
    (top.map as THREE.Texture).wrapS = (top.map as THREE.Texture).wrapT = THREE.ClampToEdgeWrapping;
    (top.map as THREE.Texture).repeat.set(1, 1);
    const side = new THREE.MeshStandardMaterial({ map: this.texture('assets/art/stone.png', 2), roughness: 0.9 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD_COLS, 0.35, ARENA_ROWS), [side, side, top, side, side, side]);
    board.position.y = -0.175;
    board.receiveShadow = true;
    board.castShadow = true;
    this.scene.add(board);
    // Marco dorado
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a84a, metalness: 0.85, roughness: 0.32 });
    const t = 0.08;
    for (const [w, d, x, z] of [
      [BOARD_COLS + 2 * t, t, 0, -ARENA_ROWS / 2 - t / 2],
      [BOARD_COLS + 2 * t, t, 0, ARENA_ROWS / 2 + t / 2],
      [t, ARENA_ROWS, -BOARD_COLS / 2 - t / 2, 0],
      [t, ARENA_ROWS, BOARD_COLS / 2 + t / 2, 0],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), gold);
      bar.position.set(x, -0.15, z);
      bar.castShadow = true;
      this.scene.add(bar);
    }
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const knob = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gold);
      knob.position.set(x * (BOARD_COLS / 2 + t / 2), 0.12, z * (ARENA_ROWS / 2 + t / 2));
      this.scene.add(knob);
    }
    // Suelo oscuro que recibe la sombra del tablero
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private buildBench(): void {
    const wood = new THREE.MeshStandardMaterial({ map: this.texture('assets/art/wood.png', 1), roughness: 0.8 });
    const width = BENCH_SIZE * BENCH_STEP + 0.3;
    const box = new THREE.Mesh(new THREE.BoxGeometry(width, 0.3, 1.05), wood);
    box.position.set(0, -0.15, BENCH_Z);
    box.receiveShadow = true;
    box.castShadow = true;
    this.bench.add(box);
    const slotMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 });
    for (let i = 0; i < BENCH_SIZE; i++) {
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), slotMat);
      slot.rotation.x = -Math.PI / 2;
      const p = this.benchWorld(i);
      slot.position.set(p.x, 0.005, p.z);
      slot.receiveShadow = true;
      this.bench.add(slot);
    }
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a84a, metalness: 0.85, roughness: 0.32 });
    for (const z of [BENCH_Z - 0.54, BENCH_Z + 0.54]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.36, 0.06), gold);
      bar.position.set(0, -0.14, z);
      this.bench.add(bar);
    }
    this.scene.add(this.bench);
  }

  // ── Tamaño y dibujo ───────────────────────────────────────────────

  /** Pone el canvas 3D exactamente debajo del canvas de Phaser. */
  syncSize(): void {
    const o = this.overlay.getBoundingClientRect();
    const p = this.parent.getBoundingClientRect();
    if (o.width === 0 || o.height === 0) return;
    Object.assign(this.canvas.style, {
      left: `${o.left - p.left}px`,
      top: `${o.top - p.top}px`,
      width: `${o.width}px`,
      height: `${o.height}px`,
    });
    this.renderer.setSize(o.width, o.height, false);
  }

  /** Un cuadro: anima figuras y efectos, saca a los que terminaron de morir y dibuja. */
  tick(): void {
    const now = performance.now();
    const real = Math.min(0.1, (now - this.last) / 1000);
    const dt = real * this.timeScale;
    this.last = now;
    if (this.viewT < 1) {
      this.viewT = Math.min(1, this.viewT + real / 0.6);
      const k = 1 - (1 - this.viewT) ** 3;
      this.camera.position.lerpVectors(this.fromPos, VIEWS[this.view].pos, k);
      this.look.lerpVectors(this.fromLook, VIEWS[this.view].look, k);
      this.camera.lookAt(this.look);
      this.camera.updateMatrixWorld();
    }
    for (const [id, actor] of this.actors) {
      actor.update(dt);
      if (actor.gone) this.removeActor(id);
    }
    this.effects.update(dt);
    this.terrain.update(real);
    this.renderer.render(this.scene, this.camera);
  }

  // ── Coordenadas ───────────────────────────────────────────────────

  /** Centro de una casilla de la arena (fila 0 a 7, columna 0 a 6), sobre el tablero. */
  cellWorld(row: number, col: number): THREE.Vector3 {
    return new THREE.Vector3(col - (BOARD_COLS - 1) / 2, this.terrain?.heightAt(row, col) ?? 0, row - (ARENA_ROWS - 1) / 2);
  }

  /** Pone el terreno de una arena (agua, obstáculos, colinas, clima…). */
  setArena(arena: ArenaDefinition): void {
    if (arena.id === this.arenaId) return;
    this.arenaId = arena.id;
    this.terrain.build(arena, (row, col) => new THREE.Vector3(col - (BOARD_COLS - 1) / 2, 0, row - (ARENA_ROWS - 1) / 2));
  }

  benchWorld(slot: number): THREE.Vector3 {
    return new THREE.Vector3((slot - (BENCH_SIZE - 1) / 2) * BENCH_STEP, 0, BENCH_Z);
  }

  spotWorld(spot: BoardSpot): THREE.Vector3 {
    return 'bench' in spot ? this.benchWorld(spot.bench) : this.cellWorld(spot.row, spot.col);
  }

  /** Punto 3D → coordenadas del juego (1280 × 720). */
  project(v: THREE.Vector3): Point {
    const p = v.clone().project(this.settledCamera());
    return { x: ((p.x + 1) / 2) * GAME_W, y: ((1 - p.y) / 2) * GAME_H };
  }

  spotScreen(spot: BoardSpot): Point {
    return this.project(this.spotWorld(spot));
  }

  private ray(x: number, y: number): THREE.Raycaster {
    this.raycaster.setFromCamera(new THREE.Vector2((x / GAME_W) * 2 - 1, 1 - (y / GAME_H) * 2), this.settledCamera());
    return this.raycaster;
  }

  /** Punto del piso (y = 0) bajo un punto de la pantalla. */
  groundAt(x: number, y: number): THREE.Vector3 | null {
    const hit = new THREE.Vector3();
    return this.ray(x, y).ray.intersectPlane(this.ground, hit) ? hit : null;
  }

  /** Casilla de la arena bajo el puntero, o null. */
  cellAt(x: number, y: number): { row: number; col: number } | null {
    const p = this.groundAt(x, y);
    if (!p) return null;
    const col = Math.floor(p.x + BOARD_COLS / 2);
    const row = Math.floor(p.z + ARENA_ROWS / 2);
    if (col < 0 || col >= BOARD_COLS || row < 0 || row >= ARENA_ROWS) return null;
    return { row, col };
  }

  /** Lugar de la banca bajo el puntero, o null. */
  benchAt(x: number, y: number): number | null {
    if (!this.bench.visible) return null;
    const p = this.groundAt(x, y);
    if (!p || Math.abs(p.z - BENCH_Z) > 0.52) return null;
    const slot = Math.round(p.x / BENCH_STEP + (BENCH_SIZE - 1) / 2);
    return slot >= 0 && slot < BENCH_SIZE && Math.abs(p.x - this.benchWorld(slot).x) < BENCH_STEP / 2 ? slot : null;
  }

  /** La figura bajo el puntero (la más cercana a la cámara), o null. */
  pickActor(x: number, y: number): string | null {
    const roots = [...this.actors.values()].filter((a) => !a.dead && a.root.visible).map((a) => a.root);
    const hits = this.ray(x, y).intersectObjects(roots, true);
    for (const h of hits) {
      const id = h.object.userData.actorId as string | undefined;
      if (id && h.object.visible) return id;
    }
    return null;
  }

  // ── Vista ─────────────────────────────────────────────────────────

  /** Cambia el encuadre de la cámara (con un movimiento suave, o de golpe). */
  setView(name: ViewName, instant = false): void {
    if (name === this.view && this.viewT >= 1) return;
    this.view = name;
    this.fromPos.copy(this.camera.position);
    this.fromLook.copy(this.look);
    this.viewT = instant ? 1 : 0;
    if (instant) {
      this.camera.position.copy(VIEWS[name].pos);
      this.look.copy(VIEWS[name].look);
      this.camera.lookAt(this.look);
      this.camera.updateMatrixWorld();
    }
  }

  /** Encuadre al que va (o en el que está) la cámara. Las coordenadas de pantalla usan este. */
  private settledCamera(): THREE.PerspectiveCamera {
    if (this.viewT >= 1) return this.camera;
    const cam = this.camera.clone();
    cam.position.copy(VIEWS[this.view].pos);
    cam.lookAt(VIEWS[this.view].look);
    cam.updateMatrixWorld();
    return cam;
  }

  setBenchVisible(visible: boolean): void {
    this.bench.visible = visible;
  }

  /** Resalta una casilla o un lugar de la banca (o nada). */
  highlight(spot: BoardSpot | null, color = 0xffe28a): void {
    this.highlightMesh.visible = spot !== null;
    if (!spot) return;
    (this.highlightMesh.material as THREE.MeshBasicMaterial).color.set(color);
    const p = this.spotWorld(spot);
    this.highlightMesh.position.set(p.x, 0.012, p.z);
  }

  // ── Figuras ───────────────────────────────────────────────────────

  addActor(id: string, defId: string, rank: Rank, enemy: boolean, pos: THREE.Vector3): Actor {
    this.removeActor(id);
    const actor = new Actor(id, defId, rank, enemy);
    actor.place(pos, true);
    this.actors.set(id, actor);
    this.scene.add(actor.root);
    return actor;
  }

  removeActor(id: string): void {
    const actor = this.actors.get(id);
    if (!actor) return;
    this.scene.remove(actor.root);
    actor.dispose();
    this.actors.delete(id);
  }

  clearActors(): void {
    for (const id of [...this.actors.keys()]) this.removeActor(id);
    this.effects.clear();
  }

  /**
   * Deja en escena exactamente estas figuras: crea las nuevas, saca las que sobran y mueve el
   * resto (caminando, o de golpe con `snap`). Si cambió el personaje o el rango, la rehace.
   */
  showFigures(
    list: readonly { id: string; defId: string; rank: Rank; enemy: boolean; spot: BoardSpot }[],
    snap = false,
    /** Hacia dónde miran (radianes; 0 = hacia la cámara). */
    facing = 0.3,
  ): void {
    const keep = new Set(list.map((f) => f.id));
    for (const id of [...this.actors.keys()]) if (!keep.has(id)) this.removeActor(id);
    for (const f of list) {
      const pos = this.spotWorld(f.spot);
      const current = this.actors.get(f.id);
      if (!current || current.defId !== f.defId || current.rank !== f.rank || current.enemy !== f.enemy || current.dead) {
        const actor = this.addActor(f.id, f.defId, f.rank, f.enemy, pos);
        if (current && !snap) actor.flash(0xffe28a, 0.4);
      } else {
        current.place(pos, snap);
      }
      const actor = this.actors.get(f.id)!;
      actor.facing = f.enemy ? -facing : facing;
    }
  }
}

let instance: World3D | null = null;

/** Crea el mundo 3D una sola vez (desde main.ts). */
export function createWorld(parent: HTMLElement, overlay: HTMLCanvasElement): World3D {
  instance ??= new World3D(parent, overlay);
  return instance;
}

/** El mundo 3D (las escenas lo usan para dibujar el tablero y las figuras). */
export function world(): World3D {
  if (!instance) throw new Error('El mundo 3D todavía no se creó');
  return instance;
}
