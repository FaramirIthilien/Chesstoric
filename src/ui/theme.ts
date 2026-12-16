import { Geom, type GameObjects, type Scene } from 'phaser';
import type { Era, Rank } from '../core/types';
import { UNITS, getUnit, findUnitDef, RANK_MULTIPLIER } from '../core/data/units';
import { BANDITS, findBandit } from '../core/data/bandits';
import { TRAITS, TECH_BY_ERA } from '../core/data/traits';
import { rankLabel } from '../core/data/rules';

// Colores, tipografía, arte y piezas de UI compartidas entre escenas.
// El arte está en public/assets/art/ y se genera con scripts/art/generate.py (fantasía clásica:
// marcos dorados, cuero, madera y pasto). Para cambiar un retrato por arte a mano, reemplazá el
// PNG con el mismo nombre y tamaño.

export const FONT = 'Georgia, serif';
export const TEXT = '#e8dcc0';
export const MUTED = '#9a8f78';
export const GOLD = '#e8c46a';
export const RED = '#e0806a';
export const GREEN = '#9fd08a';
export const PANEL = 0x24201b;
export const PANEL_EDGE = 0x4a3f33;

export const ERA_COLOR: Record<Era, number> = {
  antiguedad: 0xc8963e,
  medieval: 0x9a4a3c,
  moderna: 0x3f6f96,
};
export const NEUTRAL_COLOR = 0x5b5348;
export const COST_COLOR: Record<number, number> = {
  1: 0x8a8577,
  2: 0x4f8a4a,
  3: 0x3f6f96,
  4: 0x8a4f9a,
  5: 0xd4a73c,
};

/** "Guan Yu" → "GY", "Aníbal" → "AN", "Isabel la Católica" → "IC". */
export function initials(name: string): string {
  const words = name.split(' ').filter((w) => w[0] === w[0].toUpperCase());
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function traitName(id: string): string {
  return TRAITS.find((t) => t.id === id)?.name ?? id;
}

export function tokenColor(defId: string): number {
  const def = findUnitDef(defId);
  return def ? ERA_COLOR[def.era] : NEUTRAL_COLOR;
}

export function tokenEdge(defId: string): number {
  const def = findUnitDef(defId);
  return def ? COST_COLOR[def.cost] : 0x3d352c;
}

export function displayName(defId: string): string {
  if (defId === 'jinete') return 'Jinete mongol';
  return findUnitDef(defId)?.name ?? findBandit(defId)?.name ?? defId;
}

/** Texto del panel de detalle de un personaje. */
export function unitDetail(defId: string, rank: Rank | null): string {
  const def = getUnit(defId);
  const mult = RANK_MULTIPLIER[rank ?? 1];
  const st = def.baseStats;
  const title = rank ? `${def.name} · ${rankLabel(rank)}` : def.name;
  const origin = def.origin === 'mitico' ? 'Mítico (Oriental y Occidental)' : traitName(def.origin);
  const lines = [
    title,
    `${def.cost} de Lealtad · ${traitName(def.era)} · ${def.roles.map(traitName).join(' · ')}`,
    origin,
    '',
    `Vida ${Math.round(st.maxHp * mult)} · Ataque ${Math.round(st.attack * mult)} · Armadura ${st.armor}`,
    `Velocidad ${st.attackSpeed} · Alcance ${st.range} · Determinación ${st.maxResolve} · TEC ${TECH_BY_ERA[def.era]}`,
    '',
    `Habilidad: ${def.ability.name}`,
    def.ability.text,
    '',
    `Pasiva: ${def.passive.name}`,
    def.passive.text,
  ];
  if (def.note) lines.push('', `Dato histórico: ${def.note}`);
  return lines.join('\n');
}

// ── Arte ────────────────────────────────────────────────────────────

const ART = 'assets/art';
/** Personajes con retrato: el elenco, los bandidos y el jinete de la Horda. */
export const PORTRAIT_IDS = [...UNITS.map((u) => u.id), ...BANDITS.map((b) => b.id), 'jinete'];

/** Carga todo el arte. Se llama una vez desde la primera escena. */
export function preloadArt(scene: Scene): void {
  for (const key of ['background', 'board-planning', 'board-arena', 'panel', 'button', 'button-hover', 'bench', 'card', 'pedestal']) {
    scene.load.image(key, `${ART}/${key}.png`);
  }
  for (const id of PORTRAIT_IDS) {
    scene.load.image(`portrait-${id}`, `${ART}/portraits/${id}.png`);
    scene.load.image(`token-${id}`, `${ART}/tokens/${id}.png`);
  }
}

export function addBackground(scene: Scene): void {
  scene.add.image(0, 0, 'background').setOrigin(0, 0).setDepth(-100);
}

/** Panel de cuero con marco dorado, de cualquier tamaño (nine-slice). */
export function addPanel(scene: Scene, x: number, y: number, width: number, height: number): GameObjects.NineSlice {
  return scene.add.nineslice(x, y, 'panel', undefined, width, height, 26, 26, 26, 26).setOrigin(0, 0);
}

export interface ButtonHandle {
  bg: GameObjects.NineSlice;
  label: GameObjects.Text;
  setEnabled(enabled: boolean): void;
  setText(text: string): void;
  setVisible(visible: boolean): void;
  /** Marca el botón como elegido (brillo dorado). */
  setSelected(selected: boolean): void;
}

/** Botón de madera con marco dorado. */
export function makeButton(
  scene: Scene,
  x: number,
  y: number,
  width: number,
  text: string,
  onClick: () => void,
  options: { height?: number; fontSize?: number; accent?: number } = {},
): ButtonHandle {
  const height = options.height ?? 42;
  let enabled = true;
  let selected = false;
  const bg = scene.add
    .nineslice(x, y, 'button', undefined, width, height, 14, 14, 12, 12)
    .setInteractive({ useHandCursor: true });
  if (options.accent !== undefined) bg.setTint(options.accent);
  const label = scene.add
    .text(x, y, text, {
      fontFamily: FONT,
      fontSize: `${options.fontSize ?? 17}px`,
      color: '#f4e6c0',
      align: 'center',
      stroke: '#1d140c',
      strokeThickness: 3,
    })
    .setOrigin(0.5);
  bg.on('pointerover', () => enabled && bg.setTexture('button-hover'));
  bg.on('pointerout', () => bg.setTexture('button'));
  bg.on('pointerdown', () => enabled && onClick());
  return {
    bg,
    label,
    setEnabled(value: boolean) {
      enabled = value;
      bg.setAlpha(value ? 1 : 0.5);
      label.setAlpha(value ? 1 : 0.55);
    },
    setText(value: string) {
      label.setText(value);
    },
    setVisible(value: boolean) {
      bg.setVisible(value);
      label.setVisible(value);
    },
    setSelected(value: boolean) {
      if (value === selected) return;
      selected = value;
      if (value) bg.setTint(0xffe7a0);
      else if (options.accent !== undefined) bg.setTint(options.accent);
      else bg.clearTint();
      label.setColor(value ? '#fff4c8' : '#f4e6c0');
    },
  };
}

export interface Figure {
  container: GameObjects.Container;
  ring: GameObjects.Arc;
  token: GameObjects.Image;
}

/** Medida de la figura en la fila del frente; en las filas del fondo se achica. */
export const FIGURE = { token: 58, lift: 36, pedestal: 80 } as const;

/**
 * Figura de una unidad parada sobre el tablero: base dorada, medallón con el retrato, aro del
 * color del costo (rojo si es enemiga) y galones del rango. El origen del contenedor es el punto
 * donde apoya en la casilla; el área para tocarla cubre el medallón y la base.
 */
export function makeFigure(scene: Scene, defId: string, rank: Rank, enemy = false): Figure {
  const r = FIGURE.token / 2;
  const pedestal = scene.add.image(0, 0, 'pedestal').setOrigin(0.5, 22 / 56);
  pedestal.setDisplaySize(FIGURE.pedestal, (FIGURE.pedestal * 56) / 128);
  const token = scene.add.image(0, -FIGURE.lift, `token-${defId}`).setDisplaySize(FIGURE.token, FIGURE.token);
  const ring = scene.add.circle(0, -FIGURE.lift, r, 0x000000, 0).setStrokeStyle(4, enemy ? 0xb03a2e : tokenEdge(defId));
  const parts: GameObjects.GameObject[] = [pedestal, token, ring];
  if (findUnitDef(defId) || defId.includes('bandido')) parts.push(drawChevrons(scene, rank, -3, 0.75));
  const container = scene.add.container(0, 0, parts);
  container.setInteractive(new Geom.Rectangle(-r - 4, -FIGURE.lift - r - 4, 2 * r + 8, FIGURE.lift + r + 22), Geom.Rectangle.Contains);
  return { container, ring, token };
}

/** Galones del rango: 1 para Milicia, 2 para Soldado, 3 para Élite (dorados). */
export function drawChevrons(scene: Scene, rank: Rank, y = 9, scale = 1): GameObjects.Graphics {
  const g = scene.add.graphics();
  const color = rank === 3 ? 0xffe28a : 0xffffff;
  g.fillStyle(0x1d140c, 0.65);
  g.fillRoundedRect(-11 * scale, y - 3 * scale, 22 * scale, (rank * 5 + 9) * scale, 4 * scale);
  for (const [width, stroke] of [[5 * scale, 0x1d1a16], [2.5 * scale, color]] as const) {
    g.lineStyle(width, stroke, 1);
    for (let i = 0; i < rank; i++) {
      const top = y + i * 5 * scale;
      g.beginPath();
      g.moveTo(-8 * scale, top + 5 * scale);
      g.lineTo(0, top);
      g.lineTo(8 * scale, top + 5 * scale);
      g.strokePath();
    }
  }
  return g;
}
