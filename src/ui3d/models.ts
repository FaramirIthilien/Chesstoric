import * as THREE from 'three';
import type { Rank } from '../core/types';
import { findUnitDef } from '../core/data/units';
import { findBandit } from '../core/data/bandits';

// Modelos 3D de los personajes: miniaturas low-poly de juego de mesa, armadas con primitivas.
// Cada personaje es una ficha de datos (MODELS) y un único constructor arma la figura por partes
// (piernas o falda, torso, brazos, cabeza, peinado, barba, tocado, capa y arma). Las partes que se
// animan quedan en grupos propios con el pivote en la articulación.
// El frente del modelo mira hacia +z.

type BodyStyle =
  | 'robe' | 'kimono' | 'kaftan' | 'deel' | 'gown' | 'dress' | 'toga'
  | 'plate' | 'cuirass' | 'lamellar' | 'leather' | 'tartan' | 'doublet' | 'cloak';
type HairStyle = 'short' | 'cropped' | 'long' | 'wild' | 'curly' | 'curly-long' | 'parted' | 'bob' | 'topknot' | 'bald';
type BeardStyle = 'stubble' | 'thin' | 'goatee' | 'short' | 'full' | 'big' | 'long' | 'very-long' | 'mongol';
type Headgear =
  | 'guan-cap' | 'bronze-helmet' | 'crown' | 'scholar-cap' | 'turban' | 'big-turban'
  | 'joseon-helmet' | 'luther-cap' | 'laurel' | 'fur-hat' | 'hood';
export type Weapon =
  | 'glaive' | 'spear' | 'claymore' | 'banner' | 'two-swords' | 'scimitar' | 'bow'
  | 'axe' | 'dagger' | 'scroll' | 'book' | 'quill' | 'sword';

interface ModelSpec {
  skin: number;
  body: [BodyStyle, number, number];
  hair: [HairStyle, number];
  beard?: [BeardStyle, number];
  head?: Headgear;
  weapon?: Weapon;
  cape?: number;
  veil?: boolean;
  torc?: boolean;
  mask?: number;
  eyepatch?: boolean;
  hood?: number;
  broad?: boolean;
}

const SKIN = { light: 0xe8be9e, fair: 0xf0ccb2, olive: 0xc6966c, tan: 0xcea070, east: 0xe2b88c, red: 0xb04030 };

export const MODELS: Record<string, ModelSpec> = {
  'guan-yu': { skin: SKIN.red, body: ['robe', 0x2e7a46, 0xd2aa46], hair: ['short', 0x141212], beard: ['very-long', 0x141212], head: 'guan-cap', weapon: 'glaive', broad: true },
  anibal: { skin: SKIN.olive, body: ['cuirass', 0xb4782e, 0xa01e1e], hair: ['curly', 0x1e1612], beard: ['full', 0x1e1612], head: 'bronze-helmet', weapon: 'sword', cape: 0xa01e1e },
  isabel: { skin: SKIN.fair, body: ['dress', 0x96181e, 0xdcb450], hair: ['parted', 0x8c4628], head: 'crown', veil: true, weapon: 'scroll' },
  wallace: { skin: SKIN.light, body: ['tartan', 0x285046, 0x1e325a], hair: ['long', 0x6e4628], beard: ['short', 0x6e4628], weapon: 'claymore', cape: 0x2c5a4c, broad: true },
  juana: { skin: SKIN.fair, body: ['plate', 0xaab0ba, 0x5a6070], hair: ['bob', 0x5a3822], weapon: 'banner' },
  confucio: { skin: SKIN.east, body: ['robe', 0xb0966e, 0x5a3c28], hair: ['short', 0xd2d2cd], beard: ['long', 0xe1e1dc], head: 'scholar-cap', weapon: 'scroll' },
  musashi: { skin: SKIN.east, body: ['kimono', 0x242834, 0x781e1e], hair: ['topknot', 0x181414], beard: ['stubble', 0x28221e], weapon: 'two-swords' },
  saladino: { skin: SKIN.olive, body: ['robe', 0x1e6446, 0xdcb450], hair: ['short', 0x1e1814], beard: ['full', 0x221a16], head: 'turban', weapon: 'scimitar', cape: 0x1e6446 },
  yi: { skin: SKIN.east, body: ['lamellar', 0x821e22, 0xc8a046], hair: ['short', 0x181414], beard: ['thin', 0x1e1a18], head: 'joseon-helmet', weapon: 'spear' },
  lutero: { skin: SKIN.light, body: ['gown', 0x1a181a, 0x50382a], hair: ['short', 0x3c281e], head: 'luther-cap', weapon: 'book' },
  boudica: { skin: SKIN.fair, body: ['cloak', 0x3c6e3c, 0xbe8228], hair: ['wild', 0xbe461e], torc: true, weapon: 'spear', cape: 0x3c6e3c },
  cesar: { skin: SKIN.light, body: ['toga', 0xece6d6, 0xaa1e24], hair: ['cropped', 0x463224], head: 'laurel', weapon: 'sword', cape: 0xaa1e24 },
  soliman: { skin: SKIN.light, body: ['kaftan', 0xaa2828, 0xe6be5a], hair: ['short', 0x32241c], beard: ['full', 0x3c2c22], head: 'big-turban', weapon: 'sword' },
  gengis: { skin: SKIN.tan, body: ['deel', 0x284678, 0x8c643c], hair: ['short', 0x1e1814], beard: ['mongol', 0x28201a], head: 'fur-hat', weapon: 'bow', broad: true },
  descartes: { skin: SKIN.light, body: ['doublet', 0x1c1a1e, 0xe6e6e1], hair: ['curly-long', 0x2e201a], beard: ['goatee', 0x2e201a], weapon: 'quill' },
  bandido: { skin: SKIN.light, body: ['leather', 0x5a4028, 0x3c2c1e], hair: ['short', 0x3c2c1e], head: 'hood', hood: 0x604830, mask: 0x6e1e1a, weapon: 'dagger' },
  'arquero-bandido': { skin: SKIN.tan, body: ['leather', 0x3c4c2c, 0x32281e], hair: ['short', 0x3c2c1e], head: 'hood', hood: 0x38502c, weapon: 'bow' },
  'jefe-bandido': { skin: SKIN.light, body: ['leather', 0x463222, 0x8c6e46], hair: ['bald', 0], beard: ['big', 0x1e1814], eyepatch: true, weapon: 'axe', broad: true },
  jinete: { skin: SKIN.tan, body: ['lamellar', 0x6e5032, 0xaa8246], hair: ['short', 0x1e1814], beard: ['mongol', 0x28201a], head: 'fur-hat', weapon: 'bow' },
};

const COST_COLOR: Record<number, number> = { 1: 0x8a8577, 2: 0x4f9a4a, 3: 0x3f7fb6, 4: 0x9a4fae, 5: 0xe0b03c };
const RANK_BASE: Record<Rank, number> = { 1: 0x9a6a3a, 2: 0xc8ccd4, 3: 0xe8b84a };
/** La figura crece un poco con el rango. */
export const RANK_SCALE: Record<Rank, number> = { 1: 1.3, 2: 1.45, 3: 1.6 };

export interface Figure3D {
  root: THREE.Group;
  /** Todo lo que está sobre la base: se inclina, salta y cae. */
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  weapon: Weapon | null;
  /** Aro de la base: color del costo, o rojo si es enemiga. */
  ring: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  /** Alto hasta la coronilla, en unidades del mundo (ya con la escala del rango). */
  height: number;
  /** Alcance en casillas (decide si el ataque es cuerpo a cuerpo o a distancia). */
  range: number;
}

class Builder {
  materials: THREE.MeshStandardMaterial[] = [];
  private cache = new Map<string, THREE.MeshStandardMaterial>();

  mat(color: number, opts: { metal?: number; rough?: number; transparent?: number } = {}): THREE.MeshStandardMaterial {
    const key = `${color}:${opts.metal ?? 0}:${opts.rough ?? 0.75}:${opts.transparent ?? 1}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        metalness: opts.metal ?? 0,
        roughness: opts.rough ?? 0.75,
        flatShading: true,
        transparent: (opts.transparent ?? 1) < 1,
        opacity: opts.transparent ?? 1,
      });
      this.cache.set(key, m);
      this.materials.push(m);
    }
    return m;
  }

  mesh(geo: THREE.BufferGeometry, color: number, opts?: Parameters<Builder['mat']>[1]): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mat(color, opts));
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}

const gold = { metal: 0.85, rough: 0.35 };
const steel = { metal: 0.8, rough: 0.3 };

function at<T extends THREE.Object3D>(obj: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  return obj;
}

const SKIRT: readonly BodyStyle[] = ['robe', 'kimono', 'kaftan', 'deel', 'gown', 'dress', 'toga'];

/** Arma la figura de un personaje (o bandido, o jinete). */
export function buildFigure(defId: string, rank: Rank, enemy: boolean): Figure3D {
  const spec = MODELS[defId] ?? MODELS.bandido;
  const b = new Builder();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const [style, color, trim] = spec.body;
  const wide = spec.broad ? 1.12 : 1;

  // Base de miniatura: disco del color del rango con aro del costo o rojo si es enemiga.
  const base = b.mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.07, 20), RANK_BASE[rank], { metal: 0.7, rough: 0.4 });
  root.add(at(base, 0, 0.035, 0));
  const def = findUnitDef(defId);
  const ringColor = enemy ? 0xc0392b : def ? COST_COLOR[def.cost] : 0x8a8577;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.355, 0.025, 6, 28),
    new THREE.MeshStandardMaterial({ color: ringColor, emissive: ringColor, emissiveIntensity: 0.45, roughness: 0.5 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.07;
  root.add(ring);

  // Piernas o falda
  let legL: THREE.Group | null = null;
  let legR: THREE.Group | null = null;
  if (SKIRT.includes(style)) {
    const skirt = b.mesh(new THREE.CylinderGeometry(0.15 * wide, 0.24 * wide, 0.36, 10), color);
    body.add(at(skirt, 0, 0.25, 0));
    const hem = b.mesh(new THREE.CylinderGeometry(0.245 * wide, 0.245 * wide, 0.03, 10), trim);
    body.add(at(hem, 0, 0.085, 0));
  } else {
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.07 * wide, 0.33, 0);
      const thigh = b.mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.2, 6), style === 'plate' ? color : 0x3a2c22, style === 'plate' ? steel : undefined);
      leg.add(at(thigh, 0, -0.1, 0));
      const boot = b.mesh(new THREE.BoxGeometry(0.1, 0.07, 0.15), 0x2a1e16);
      leg.add(at(boot, 0, -0.225, 0.02));
      body.add(leg);
      if (side < 0) legL = leg;
      else legR = leg;
    }
  }

  // Torso
  const torsoMat = style === 'plate' ? steel : style === 'cuirass' ? { metal: 0.6, rough: 0.45 } : undefined;
  const torso = b.mesh(new THREE.CylinderGeometry(0.17 * wide, 0.14 * wide, 0.26, 10), color, torsoMat);
  body.add(at(torso, 0, 0.53, 0));
  if (style === 'tartan') {
    for (const y of [0.47, 0.55, 0.62]) body.add(at(b.mesh(new THREE.CylinderGeometry(0.172 * wide, 0.165 * wide, 0.02, 10), trim), 0, y, 0));
    body.add(at(b.mesh(new THREE.BoxGeometry(0.06, 0.3, 0.02), 0xa0342a), 0.06, 0.53, 0.15, 0, 0, 0.6));
  }
  if (style === 'lamellar') {
    for (let i = 0; i < 4; i++) body.add(at(b.mesh(new THREE.CylinderGeometry(0.175 * wide, 0.175 * wide, 0.015, 10), trim, gold), 0, 0.44 + i * 0.06, 0));
  }
  // Cinturón / faja
  body.add(at(b.mesh(new THREE.CylinderGeometry(0.15 * wide, 0.15 * wide, 0.035, 10), trim, style === 'kaftan' || style === 'dress' ? gold : undefined), 0, 0.42, 0));
  // Cruce de túnica
  if (['robe', 'kimono', 'kaftan', 'deel', 'gown'].includes(style)) {
    body.add(at(b.mesh(new THREE.BoxGeometry(0.035, 0.27, 0.02), trim), 0.02, 0.54, 0.155, 0, 0, 0.45));
  }
  if (style === 'toga') {
    body.add(at(b.mesh(new THREE.BoxGeometry(0.07, 0.36, 0.03), trim), -0.02, 0.5, 0.15, 0, 0, -0.6));
  }
  if (style === 'doublet') {
    body.add(at(b.mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.05, 12), trim), 0, 0.66, 0));
  }
  if (style === 'deel' || style === 'kaftan' || style === 'gown') {
    body.add(at(b.mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 12), trim), 0, 0.66, 0, Math.PI / 2));
  }
  // Hombreras
  if (style === 'plate' || style === 'cuirass' || style === 'lamellar') {
    for (const side of [-1, 1]) {
      body.add(at(b.mesh(new THREE.SphereGeometry(0.075, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), style === 'lamellar' ? trim : color, steel), side * 0.19 * wide, 0.63, 0));
    }
  }
  // Capa
  if (spec.cape !== undefined) {
    const cape = b.mesh(new THREE.BoxGeometry(0.36 * wide, 0.5, 0.025), spec.cape);
    body.add(at(cape, 0, 0.42, -0.16, 0.12));
  }
  if (spec.torc) body.add(at(b.mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 14), 0xe0b040, gold), 0, 0.67, 0.02, Math.PI / 2 - 0.2));

  // Brazos (pivote en el hombro)
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [arm, side] of [[armL, -1], [armR, 1]] as const) {
    arm.position.set(side * 0.2 * wide, 0.63, 0);
    const sleeve = b.mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 6), style === 'plate' ? color : color, style === 'plate' ? steel : undefined);
    arm.add(at(sleeve, 0, -0.12, 0));
    const hand = b.mesh(new THREE.SphereGeometry(0.04, 6, 5), spec.skin);
    arm.add(at(hand, 0, -0.25, 0.01));
    arm.rotation.z = side * 0.12;
    body.add(arm);
  }

  // Cabeza
  const head = new THREE.Group();
  head.position.set(0, 0.79, 0);
  body.add(head);
  head.add(at(b.mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 6), spec.skin), 0, -0.09, 0));
  const skull = b.mesh(new THREE.SphereGeometry(0.115, 12, 10), spec.skin);
  skull.scale.set(1, 1.08, 1);
  head.add(skull);
  head.add(at(b.mesh(new THREE.ConeGeometry(0.02, 0.05, 4), spec.skin), 0, -0.01, 0.115, Math.PI / 2));
  for (const side of [-1, 1]) {
    if (spec.eyepatch && side === 1) {
      head.add(at(b.mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), 0x111111), side * 0.042, 0.02, 0.105));
      continue;
    }
    head.add(at(b.mesh(new THREE.SphereGeometry(0.016, 6, 4), 0x1a120c), side * 0.042, 0.02, 0.105));
    head.add(at(b.mesh(new THREE.BoxGeometry(0.045, 0.012, 0.01), spec.hair[0] === 'bald' ? 0x2a2018 : spec.hair[1]), side * 0.044, 0.055, 0.108, 0, 0, side * -0.15));
  }
  addHair(b, head, spec.hair[0], spec.hair[1]);
  if (spec.beard) addBeard(b, head, spec.beard[0], spec.beard[1]);
  if (spec.mask !== undefined) head.add(at(b.mesh(new THREE.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2.6), spec.mask), 0, 0, 0.005));
  if (spec.head) addHeadgear(b, head, spec.head, spec);

  // Arma
  if (spec.weapon) addWeapon(b, armR, armL, spec.weapon);

  const scale = RANK_SCALE[rank];
  body.scale.setScalar(scale);
  base.scale.set(scale / 1.3, 1, scale / 1.3);
  ring.scale.setScalar(scale / 1.3);
  root.traverse((o) => (o.userData.figure = true));
  return {
    root,
    body,
    head,
    armL,
    armR,
    legL,
    legR,
    weapon: spec.weapon ?? null,
    ring,
    materials: b.materials,
    height: 0.93 * scale,
    range: def?.baseStats.range ?? findBandit(defId)?.baseStats.range ?? 1,
  };
}

function addHair(b: Builder, head: THREE.Group, style: HairStyle, color: number): void {
  if (style === 'bald') return;
  const cap = b.mesh(new THREE.SphereGeometry(0.124, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.1), color);
  cap.rotation.x = -0.35;
  head.add(cap);
  if (style === 'long' || style === 'wild' || style === 'curly-long' || style === 'parted') {
    const len = style === 'parted' ? 0.2 : 0.24;
    const back = b.mesh(new THREE.BoxGeometry(style === 'wild' ? 0.3 : 0.24, len, 0.08), color);
    head.add(at(back, 0, -0.08, -0.07));
    for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.BoxGeometry(0.05, len * 0.8, 0.09), color), side * 0.115, -0.06, 0.0));
  }
  if (style === 'bob') {
    head.add(at(b.mesh(new THREE.CylinderGeometry(0.13, 0.135, 0.1, 12, 1, true), color), 0, -0.02, -0.01));
  }
  if (style === 'topknot') head.add(at(b.mesh(new THREE.SphereGeometry(0.045, 8, 6), color), 0, 0.13, -0.03));
  if (style === 'curly' || style === 'curly-long' || style === 'wild') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      head.add(at(b.mesh(new THREE.SphereGeometry(0.04, 6, 4), color), Math.cos(a) * 0.11, 0.06, Math.sin(a) * 0.11 - 0.01));
    }
  }
}

function addBeard(b: Builder, head: THREE.Group, style: BeardStyle, color: number): void {
  if (style === 'stubble') {
    head.add(at(b.mesh(new THREE.SphereGeometry(0.116, 10, 6, 0, Math.PI * 2, Math.PI / 1.8, Math.PI / 3.5), color, { transparent: 0.5 }), 0, 0, 0.004));
    return;
  }
  // bigote
  if (style === 'mongol') {
    for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 4), color), side * 0.035, -0.08, 0.1, 0, 0, side * 0.2));
  } else {
    head.add(at(b.mesh(new THREE.BoxGeometry(0.08, 0.018, 0.02), color), 0, -0.035, 0.112));
  }
  const length = { thin: 0.06, goatee: 0.07, short: 0.08, full: 0.12, big: 0.17, long: 0.24, 'very-long': 0.34, mongol: 0.05 }[style];
  const width = { thin: 0.025, goatee: 0.03, short: 0.1, full: 0.1, big: 0.12, long: 0.08, 'very-long': 0.085, mongol: 0.02 }[style];
  const beard = b.mesh(new THREE.ConeGeometry(width, length, 6), color);
  head.add(at(beard, 0, -0.06 - length / 2, 0.075, Math.PI + 0.25));
}

function addHeadgear(b: Builder, head: THREE.Group, kind: Headgear, spec: ModelSpec): void {
  switch (kind) {
    case 'guan-cap': {
      head.add(at(b.mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 10), 0x2e7a46), 0, 0.09, -0.01));
      head.add(at(b.mesh(new THREE.SphereGeometry(0.05, 8, 6), 0x2e7a46), 0, 0.16, -0.02));
      for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.BoxGeometry(0.02, 0.2, 0.04), 0x1f5a32), side * 0.12, -0.02, -0.06, 0.2, 0, side * 0.15));
      break;
    }
    case 'bronze-helmet': {
      head.add(at(b.mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), 0xc48a3c, gold), 0, 0.01, 0));
      for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.BoxGeometry(0.03, 0.09, 0.07), 0xc48a3c, gold), side * 0.115, -0.04, 0.04));
      head.add(at(b.mesh(new THREE.BoxGeometry(0.03, 0.09, 0.26), 0xa01e1e), 0, 0.16, -0.01));
      break;
    }
    case 'crown': {
      if (spec.veil) head.add(at(b.mesh(new THREE.ConeGeometry(0.16, 0.34, 10, 1, true), 0xf4f0e6), 0, -0.07, -0.03));
      head.add(at(b.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.045, 12, 1, true), 0xe0b040, gold), 0, 0.11, 0));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        head.add(at(b.mesh(new THREE.ConeGeometry(0.018, 0.05, 4), 0xe0b040, gold), Math.cos(a) * 0.1, 0.155, Math.sin(a) * 0.1));
      }
      head.add(at(b.mesh(new THREE.SphereGeometry(0.018, 6, 4), 0xb0101a, { metal: 0.3, rough: 0.2 }), 0, 0.12, 0.1));
      break;
    }
    case 'scholar-cap':
      head.add(at(b.mesh(new THREE.BoxGeometry(0.12, 0.09, 0.12), 0x18161a), 0, 0.15, -0.01));
      head.add(at(b.mesh(new THREE.BoxGeometry(0.2, 0.02, 0.14), 0x18161a), 0, 0.11, -0.01));
      break;
    case 'turban':
      head.add(at(b.mesh(new THREE.TorusGeometry(0.1, 0.05, 6, 14), 0xf0ece2), 0, 0.09, 0, Math.PI / 2));
      head.add(at(b.mesh(new THREE.SphereGeometry(0.08, 8, 6), 0x1e6446), 0, 0.13, 0));
      break;
    case 'big-turban': {
      const t = b.mesh(new THREE.SphereGeometry(0.16, 12, 10), 0xf6f4ee);
      t.scale.set(1.15, 1.05, 1.1);
      head.add(at(t, 0, 0.15, -0.01));
      head.add(at(b.mesh(new THREE.SphereGeometry(0.025, 6, 4), 0xc0101a, { metal: 0.3, rough: 0.2 }), 0, 0.15, 0.17));
      head.add(at(b.mesh(new THREE.ConeGeometry(0.025, 0.22, 5), 0xffffff), 0.02, 0.38, 0.1, -0.2, 0, -0.15));
      break;
    }
    case 'joseon-helmet':
      head.add(at(b.mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x2a2828, steel), 0, 0.02, 0));
      head.add(at(b.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 14), 0xb48c3c, gold), 0, 0.02, 0));
      head.add(at(b.mesh(new THREE.ConeGeometry(0.04, 0.12, 6), 0xc01818), 0, 0.2, 0));
      for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.BoxGeometry(0.03, 0.12, 0.1), 0x821e22), side * 0.13, -0.05, -0.02));
      break;
    case 'luther-cap': {
      const cap = b.mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), 0x161416);
      cap.scale.set(1.05, 0.8, 1.05);
      head.add(at(cap, 0, 0.02, -0.005));
      for (const side of [-1, 1]) head.add(at(b.mesh(new THREE.BoxGeometry(0.03, 0.1, 0.09), 0x161416), side * 0.125, -0.03, -0.01));
      break;
    }
    case 'laurel':
      head.add(at(b.mesh(new THREE.TorusGeometry(0.115, 0.022, 5, 16, Math.PI * 1.6), 0x4c8a34), 0, 0.07, 0, Math.PI / 2 - 0.25, 0, Math.PI * 0.7));
      break;
    case 'fur-hat':
      head.add(at(b.mesh(new THREE.ConeGeometry(0.1, 0.16, 8), 0x962822), 0, 0.17, -0.01));
      head.add(at(b.mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12), 0x7a5a3c), 0, 0.09, 0, Math.PI / 2));
      break;
    case 'hood': {
      const hood = b.mesh(new THREE.SphereGeometry(0.145, 12, 8, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.75), spec.hood ?? 0x604830);
      hood.rotation.y = Math.PI / 2;
      head.add(at(hood, 0, 0.01, -0.01));
      head.add(at(b.mesh(new THREE.ConeGeometry(0.06, 0.12, 6), spec.hood ?? 0x604830), 0, 0.1, -0.1, -0.9));
      break;
    }
  }
}

function addWeapon(b: Builder, armR: THREE.Group, armL: THREE.Group, weapon: Weapon): void {
  const wood = 0x5a3a1c;
  const hand = (g: THREE.Group) => {
    const w = new THREE.Group();
    w.position.set(0, -0.25, 0.02);
    g.add(w);
    return w;
  };
  const r = hand(armR);
  const sword = (g: THREE.Group, len: number, color = 0xd0d4dc) => {
    g.add(at(b.mesh(new THREE.BoxGeometry(0.03, len, 0.012), color, steel), 0, 0, len / 2 + 0.05, Math.PI / 2));
    g.add(at(b.mesh(new THREE.BoxGeometry(0.11, 0.02, 0.025), 0xb08a3c, gold), 0, 0, 0.04));
    g.add(at(b.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.07, 5), 0x3a2414), 0, 0, 0.0, Math.PI / 2));
  };
  switch (weapon) {
    case 'sword':
      sword(r, 0.32);
      break;
    case 'claymore':
      sword(r, 0.5);
      break;
    case 'two-swords': {
      sword(r, 0.36);
      sword(hand(armL), 0.3);
      break;
    }
    case 'dagger':
      sword(r, 0.14);
      break;
    case 'scimitar': {
      const blade = b.mesh(new THREE.TorusGeometry(0.25, 0.018, 4, 10, Math.PI / 2.6), 0xd0d4dc, steel);
      r.add(at(blade, 0, -0.25, 0.04, 0, Math.PI / 2, 0));
      r.add(at(b.mesh(new THREE.BoxGeometry(0.09, 0.02, 0.025), 0xb08a3c, gold), 0, 0, 0.04));
      break;
    }
    case 'glaive':
    case 'spear': {
      r.add(at(b.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.95, 5), wood), 0, 0.28, 0.0));
      if (weapon === 'spear') {
        r.add(at(b.mesh(new THREE.ConeGeometry(0.035, 0.13, 4), 0xd0d4dc, steel), 0, 0.81, 0));
      } else {
        const blade = b.mesh(new THREE.TorusGeometry(0.12, 0.03, 4, 8, Math.PI / 1.6), 0xd8dce4, steel);
        r.add(at(blade, 0.07, 0.78, 0, 0, 0, -0.3));
        r.add(at(b.mesh(new THREE.SphereGeometry(0.03, 6, 4), 0xc89a3c, gold), 0, 0.72, 0));
      }
      break;
    }
    case 'axe':
      r.add(at(b.mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.5, 5), wood), 0, 0.1, 0.0));
      r.add(at(b.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8, 1, false, 0, Math.PI), 0xc0c4cc, steel), 0.0, 0.3, 0, Math.PI / 2, 0, Math.PI / 2));
      break;
    case 'banner': {
      r.add(at(b.mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 5), wood), 0, 0.33, 0));
      const flag = b.mesh(new THREE.BoxGeometry(0.28, 0.2, 0.01), 0xf2eee2);
      r.add(at(flag, 0.15, 0.72, 0));
      r.add(at(b.mesh(new THREE.ConeGeometry(0.035, 0.07, 4), 0xd4a830, gold), 0.15, 0.72, 0.01));
      break;
    }
    case 'bow': {
      const l = hand(armL);
      l.add(at(b.mesh(new THREE.TorusGeometry(0.25, 0.014, 4, 12, Math.PI * 0.9), 0x6a3e1a), 0, 0, 0.05, 0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05));
      break;
    }
    case 'scroll': {
      const l = hand(armL);
      l.add(at(b.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), 0xe8d6aa), 0, 0, 0.04, 0, 0, Math.PI / 2));
      break;
    }
    case 'book': {
      const l = hand(armL);
      l.add(at(b.mesh(new THREE.BoxGeometry(0.13, 0.16, 0.04), 0x5a2418), 0, 0.02, 0.05));
      l.add(at(b.mesh(new THREE.BoxGeometry(0.04, 0.08, 0.01), 0xd4a830, gold), 0, 0.03, 0.075));
      break;
    }
    case 'quill':
      r.add(at(b.mesh(new THREE.ConeGeometry(0.025, 0.2, 4), 0xf6f4ec), 0, 0.1, 0.02, 0, 0, 0.3));
      break;
  }
}

/** Libera la memoria de una figura que ya no se usa. */
export function disposeFigure(fig: Figure3D): void {
  fig.root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  for (const m of fig.materials) m.dispose();
  (fig.ring.material as THREE.Material).dispose();
}
