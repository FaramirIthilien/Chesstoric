import { GameObjects, Scene } from 'phaser';
import type { Era, GameState, Position, Rank, UnitInstance } from '../../core/types';
import { getUnit } from '../../core/data/units';
import { TRAITS } from '../../core/data/traits';
import {
  BENCH_SIZE,
  BOARD_COLS,
  BOARD_ROWS,
  REROLL_COST,
  SHOP_SIZE,
  XP_BUY_COST,
  eternityLabel,
  rankLabel,
} from '../../core/data/rules';
import { createGame } from '../../core/game';
import { allUnits, canMoveUnit, moveUnit } from '../../core/board';
import {
  buyUnit,
  buyXp,
  canBuyUnit,
  canBuyXp,
  canReroll,
  canSellUnit,
  reroll,
  sellUnit,
  sellValue,
  xpToNext,
} from '../../core/shop';
import { activeTier, countTraits } from '../../core/synergies';

// Fase 3: planificación. Tablero de 4 × 7, banca de 9 y tienda de 5.
// La escena nunca cambia el estado a mano: evento → función de core/ → nuevo estado → render().
// Arte provisorio: un círculo por personaje, con el color de su era y sus iniciales.

const CELL = 76;
const TOKEN_RADIUS = 30;

const BOARD_X = (1280 - BOARD_COLS * CELL) / 2;
const BOARD_Y = 96;
const BENCH_X = (1280 - BENCH_SIZE * CELL) / 2;
const BENCH_Y = BOARD_Y + BOARD_ROWS * CELL + 44;
const CARD_W = 170;
const CARD_H = 104;
const CARD_GAP = 12;
const SHOP_X = (1280 - (SHOP_SIZE * CARD_W + (SHOP_SIZE - 1) * CARD_GAP)) / 2;
const SHOP_Y = 596;

const ERA_COLOR: Record<Era, number> = {
  antiguedad: 0xc8963e,
  medieval: 0x9a4a3c,
  moderna: 0x3f6f96,
};
const COST_COLOR: Record<number, number> = {
  1: 0x8a8577,
  2: 0x4f8a4a,
  3: 0x3f6f96,
  4: 0x8a4f9a,
  5: 0xd4a73c,
};
const TEXT = '#e8dcc0';
const MUTED = '#9a8f78';
const FONT = 'Georgia, serif';

export class PlanningScene extends Scene {
  /** Estado de la partida. Público para que los tests e2e puedan leerlo. */
  state!: GameState;
  private layer: GameObjects.GameObject[] = [];
  private message!: GameObjects.Text;
  private sellZone!: GameObjects.Rectangle;
  private sellHint!: GameObjects.Text;
  private info!: GameObjects.Text;

  constructor() {
    super('PlanningScene');
  }

  create(): void {
    this.state = createGame(Math.random);
    this.drawStatic();
    this.render();
  }

  /** Reemplaza el estado y redibuja (tests e2e; más adelante, cargar una partida guardada). */
  loadState(state: GameState): void {
    this.state = state;
    this.say('');
    this.render();
  }

  // ── Acciones: siempre pasan por core/ ─────────────────────────────

  private act(reason: string | null, action: () => GameState): void {
    if (reason) {
      this.say(reason);
    } else {
      this.state = action();
      this.say('');
    }
    // Siempre se redibuja: si la acción no se pudo, la unidad arrastrada vuelve a su lugar.
    this.render();
  }

  private onBuy(slot: number): void {
    this.act(canBuyUnit(this.state, slot), () => buyUnit(this.state, slot));
  }

  private onReroll(): void {
    this.act(canReroll(this.state), () => reroll(this.state, Math.random));
  }

  private onBuyXp(): void {
    this.act(canBuyXp(this.state), () => buyXp(this.state));
  }

  private onDrop(unit: UnitInstance, x: number, y: number): void {
    if (this.sellZone.getBounds().contains(x, y)) {
      this.act(canSellUnit(this.state, unit.instanceId), () =>
        sellUnit(this.state, unit.instanceId),
      );
      return;
    }
    const to = positionAt(x, y);
    if (!to) {
      this.render(); // soltada fuera de todo: vuelve a su lugar
      return;
    }
    this.act(canMoveUnit(this.state, unit.instanceId, to), () =>
      moveUnit(this.state, unit.instanceId, to),
    );
  }

  private say(text: string): void {
    this.message.setText(text);
  }

  // ── Dibujo ────────────────────────────────────────────────────────

  /** Lo que no cambia nunca: grilla, banca, zona de la tienda y botones. */
  private drawStatic(): void {
    this.add.text(40, 28, 'Chesstoric', { fontFamily: FONT, fontSize: '30px', color: TEXT });

    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        const { x, y } = cellCenter({ row, col });
        const shade = (row + col) % 2 === 0 ? 0x2c2620 : 0x26211c;
        this.add.rectangle(x, y, CELL - 4, CELL - 4, shade).setStrokeStyle(1, 0x3d352c);
      }
    }
    this.add.text(BENCH_X, BENCH_Y - 26, 'Banca', { fontFamily: FONT, fontSize: '16px', color: MUTED });
    for (let i = 0; i < BENCH_SIZE; i++) {
      const { x, y } = cellCenter({ bench: i });
      this.add.rectangle(x, y, CELL - 4, CELL - 4, 0x1f1b17).setStrokeStyle(1, 0x3d352c);
    }

    const shopW = SHOP_SIZE * CARD_W + (SHOP_SIZE - 1) * CARD_GAP;
    this.sellZone = this.add
      .rectangle(SHOP_X - 10, SHOP_Y - 10, shopW + 20, CARD_H + 20, 0x5a2a22, 0)
      .setOrigin(0, 0);
    this.sellHint = this.add
      .text(640, SHOP_Y + CARD_H / 2, 'Soltá acá para vender', {
        fontFamily: FONT,
        fontSize: '24px',
        color: TEXT,
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.button(1060, 140, `Refrescar (${REROLL_COST})`, () => this.onReroll());
    this.button(1060, 200, `Subir de Eternidad (${XP_BUY_COST})`, () => this.onBuyXp());

    this.info = this.add
      .text(640, BENCH_Y + CELL + 14, '', { fontFamily: FONT, fontSize: '16px', color: TEXT })
      .setOrigin(0.5, 0);

    this.message = this.add
      .text(640, SHOP_Y - 26, '', { fontFamily: FONT, fontSize: '18px', color: '#e0806a' })
      .setOrigin(0.5);
  }

  private button(x: number, y: number, label: string, onClick: () => void): void {
    const bg = this.add
      .rectangle(x, y, 220, 44, 0x3a3128)
      .setStrokeStyle(2, 0xc8963e)
      .setInteractive({ useHandCursor: true });
    this.add.text(x, y, label, { fontFamily: FONT, fontSize: '17px', color: TEXT }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(0x4a3f33));
    bg.on('pointerout', () => bg.setFillStyle(0x3a3128));
    bg.on('pointerdown', onClick);
  }

  /** Redibuja todo lo que depende del estado. */
  private render(): void {
    for (const obj of this.layer) obj.destroy();
    this.layer = [];
    const player = this.state.player;

    const need = xpToNext(player.eternity);
    const xpText = need === null ? 'máxima' : `${player.xp}/${need} XP`;
    this.track(
      this.add
        .text(1240, 32, `Lealtad ${player.loyalty}   ·   ${eternityLabel(player.eternity)} (${xpText})`, {
          fontFamily: FONT,
          fontSize: '20px',
          color: TEXT,
        })
        .setOrigin(1, 0),
    );
    this.track(
      this.add
        .text(BOARD_X + BOARD_COLS * CELL, BOARD_Y - 26, `Tablero ${player.board.length}/${player.eternity}`, {
          fontFamily: FONT,
          fontSize: '16px',
          color: MUTED,
        })
        .setOrigin(1, 0),
    );
    if (player.freeRerolls > 0) {
      this.track(
        this.add
          .text(1060, 228, `Refrescos gratis: ${player.freeRerolls}`, {
            fontFamily: FONT,
            fontSize: '15px',
            color: MUTED,
          })
          .setOrigin(0.5, 0),
      );
    }

    this.drawSynergies();
    for (const unit of allUnits(player)) this.drawToken(unit);
    player.shop.forEach((defId, slot) => this.drawCard(defId, slot));
  }

  /** Lista simple de rasgos del tablero (el panel completo llega en la Fase 5). */
  private drawSynergies(): void {
    const counts = countTraits(this.state.player.board.map((u) => getUnit(u.defId)));
    let y = BOARD_Y;
    for (const trait of TRAITS) {
      const count = counts[trait.id];
      if (count === 0) continue;
      const next = trait.tiers.find((t) => t.count > count)?.count ?? trait.tiers.at(-1)!.count;
      const active = activeTier(trait.id, count) !== null;
      this.track(
        this.add.text(40, y, `${trait.name} ${count}/${next}`, {
          fontFamily: FONT,
          fontSize: '16px',
          color: active ? '#e8c46a' : MUTED,
        }),
      );
      y += 24;
    }
  }

  private drawToken(unit: UnitInstance): void {
    const def = getUnit(unit.defId);
    const { x, y } = cellCenter(unit.position);
    const circle = this.add
      .circle(0, 0, TOKEN_RADIUS, ERA_COLOR[def.era])
      .setStrokeStyle(3, COST_COLOR[def.cost]);
    const label = this.add
      .text(0, -6, initials(def.name), { fontFamily: FONT, fontSize: '20px', color: '#ffffff' })
      .setOrigin(0.5);
    const chevrons = this.drawChevrons(unit.rank);
    const token = this.add.container(x, y, [circle, label, chevrons]).setSize(CELL - 8, CELL - 8);
    token.setInteractive({ draggable: true, useHandCursor: true });
    const title = `${def.name} · ${rankLabel(unit.rank)}`;

    token.on('pointerover', () => this.info.setText(title));
    token.on('pointerout', () => this.info.setText(''));
    token.on('dragstart', () => {
      token.setDepth(10);
      this.sellZone.setFillStyle(0x5a2a22, 0.85);
      this.sellHint
        .setText(`Soltá acá para vender a ${title} (+${sellValue(unit)} de Lealtad)`)
        .setVisible(true);
    });
    token.on('drag', (_pointer: unknown, dragX: number, dragY: number) => token.setPosition(dragX, dragY));
    token.on('dragend', () => {
      this.sellZone.setFillStyle(0x5a2a22, 0);
      this.sellHint.setVisible(false);
      this.onDrop(unit, token.x, token.y);
    });
    this.track(token);
  }

  /** Galones del rango: 1 para Milicia, 2 para Soldado, 3 para Élite (dorados). */
  private drawChevrons(rank: Rank): GameObjects.Graphics {
    const g = this.add.graphics();
    const color = rank === 3 ? 0xffe28a : 0xffffff;
    // Primero un trazo oscuro más grueso, para que se lean sobre fichas de cualquier color.
    for (const [width, stroke] of [[5, 0x1d1a16], [2.5, color]] as const) {
      g.lineStyle(width, stroke, 1);
      for (let i = 0; i < rank; i++) {
        const top = 9 + i * 5;
        g.beginPath();
        g.moveTo(-8, top + 5);
        g.lineTo(0, top);
        g.lineTo(8, top + 5);
        g.strokePath();
      }
    }
    return g;
  }

  private drawCard(defId: string | null, slot: number): void {
    const x = SHOP_X + slot * (CARD_W + CARD_GAP);
    if (!defId) {
      this.track(
        this.add.rectangle(x, SHOP_Y, CARD_W, CARD_H, 0x1a1714).setOrigin(0, 0).setStrokeStyle(1, 0x3d352c),
      );
      return;
    }
    const def = getUnit(defId);
    const bg = this.add
      .rectangle(x, SHOP_Y, CARD_W, CARD_H, 0x2c2620)
      .setOrigin(0, 0)
      .setStrokeStyle(3, COST_COLOR[def.cost])
      .setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x3a3128));
    bg.on('pointerout', () => bg.setFillStyle(0x2c2620));
    bg.on('pointerdown', () => this.onBuy(slot));
    const roles = def.roles.map((r) => TRAITS.find((t) => t.id === r)!.name).join(' · ');
    const era = TRAITS.find((t) => t.id === def.era)!.name;
    this.track(bg);
    this.track(this.add.circle(x + 18, SHOP_Y + 20, 8, ERA_COLOR[def.era]));
    this.track(
      this.add.text(x + 32, SHOP_Y + 9, def.name, { fontFamily: FONT, fontSize: '16px', color: TEXT, wordWrap: { width: CARD_W - 40 } }),
    );
    this.track(this.add.text(x + 10, SHOP_Y + 52, `${era}\n${roles}`, { fontFamily: FONT, fontSize: '12px', color: MUTED }));
    this.track(
      this.add
        .text(x + CARD_W - 10, SHOP_Y + CARD_H - 8, `${def.cost} de Lealtad`, { fontFamily: FONT, fontSize: '13px', color: TEXT })
        .setOrigin(1, 1),
    );
  }

  private track<T extends GameObjects.GameObject>(obj: T): T {
    this.layer.push(obj);
    return obj;
  }
}

function cellCenter(pos: Position): { x: number; y: number } {
  if ('bench' in pos) return { x: BENCH_X + pos.bench * CELL + CELL / 2, y: BENCH_Y + CELL / 2 };
  return { x: BOARD_X + pos.col * CELL + CELL / 2, y: BOARD_Y + pos.row * CELL + CELL / 2 };
}

/** Lugar del tablero o de la banca bajo un punto, o null si no hay ninguno. */
export function positionAt(x: number, y: number): Position | null {
  const col = Math.floor((x - BOARD_X) / CELL);
  const row = Math.floor((y - BOARD_Y) / CELL);
  if (row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS && x >= BOARD_X && y >= BOARD_Y) {
    return { row, col };
  }
  const bench = Math.floor((x - BENCH_X) / CELL);
  if (y >= BENCH_Y && y < BENCH_Y + CELL && x >= BENCH_X && bench >= 0 && bench < BENCH_SIZE) {
    return { bench };
  }
  return null;
}

/** "Guan Yu" → "GY", "Aníbal" → "AN", "Isabel la Católica" → "IC". */
function initials(name: string): string {
  const words = name.split(' ').filter((w) => w[0] === w[0].toUpperCase());
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}
