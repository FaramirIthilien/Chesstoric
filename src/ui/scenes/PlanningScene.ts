import { GameObjects, Scene } from 'phaser';
import type { GameState, Position, RoundReport, RoundSideReport, UnitInstance } from '../../core/types';
import { getUnit } from '../../core/data/units';
import { TRAITS, type TraitId } from '../../core/data/traits';
import {
  BENCH_SIZE,
  BOARD_COLS,
  BOARD_ROWS,
  REROLL_COST,
  SHOP_SIZE,
  XP_BUY_COST,
  eternityLabel,
  gloryToLoyalty,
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
import {
  battleReport,
  canCollectGlory,
  canRetreat,
  collectGlory,
  giveUp,
  onBrinkOfOblivion,
  opponentOf,
  prepareCombat,
  retreatBeforeCombat,
} from '../../core/round';
import {
  ERA_COLOR,
  COST_COLOR,
  FONT,
  GOLD,
  GREEN,
  MUTED,
  PANEL,
  PANEL_EDGE,
  RED,
  TEXT,
  drawChevrons,
  initials,
  makeButton,
  tokenColor,
  tokenEdge,
  traitName,
  unitDetail,
  type ButtonHandle,
} from '../theme';

// Planificación: tablero de 4 × 7, banca de 9, tienda de 5, economía y botón de combate.
// La escena nunca cambia el estado a mano: evento → función de core/ → nuevo estado → render().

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

const RIGHT_X = 1128;
const BUTTON_W = 236;
const DETAIL_X = 16;
const DETAIL_Y = 330;
const DETAIL_W = 270;
const DETAIL_H = 252;
const DEFAULT_DETAIL = 'Pasá el mouse por un personaje o una sinergia para ver sus datos.';

export class PlanningScene extends Scene {
  /** Estado de la partida. Público para que los tests e2e puedan leerlo. */
  state!: GameState;
  private layer: GameObjects.GameObject[] = [];
  private overlay: GameObjects.GameObject[] = [];
  private message!: GameObjects.Text;
  private sellZone!: GameObjects.Rectangle;
  private sellHint!: GameObjects.Text;
  private info!: GameObjects.Text;
  private detail!: GameObjects.Text;
  private buttons!: Record<'fight' | 'reroll' | 'xp' | 'glory' | 'retreat' | 'oblivion', ButtonHandle>;
  private confirmOblivion = false;

  constructor() {
    super('PlanningScene');
  }

  create(): void {
    this.state = createGame(Math.random);
    this.layer = [];
    this.overlay = [];
    this.drawStatic();
    this.render();
  }

  /** Reemplaza el estado y redibuja (tests e2e; más adelante, cargar una partida guardada). */
  loadState(state: GameState): void {
    this.state = state;
    this.closeOverlay();
    this.say('');
    this.render();
  }

  /** La escena de combate devuelve el estado con la ronda cerrada. */
  afterRound(state: GameState): void {
    this.state = state;
    this.say('');
    this.render();
    if (state.winner) this.showGameOver();
    else if (state.lastRound) this.showSummary(state.lastRound);
  }

  // ── Acciones: siempre pasan por core/ ─────────────────────────────

  private act(reason: string | null, action: () => GameState): void {
    if (reason) {
      this.say(reason);
    } else {
      this.state = action();
      this.say('');
    }
    this.confirmOblivion = false;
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

  private onCollectGlory(): void {
    this.act(canCollectGlory(this.state), () => collectGlory(this.state));
  }

  private onRetreat(): void {
    const reason = canRetreat(this.state);
    if (reason) {
      this.say(reason);
      return;
    }
    this.afterRound(retreatBeforeCombat(this.state, Math.random));
  }

  private onOblivion(): void {
    if (!this.confirmOblivion) {
      this.confirmOblivion = true;
      this.say('El Olvido abandona la partida y te deja último. Tocá de nuevo para confirmar.');
      this.render();
      return;
    }
    this.confirmOblivion = false;
    this.say('');
    this.state = giveUp(this.state);
    this.render();
    this.showGameOver();
  }

  private onFight(): void {
    if (this.state.winner) return;
    const { state, combat } = prepareCombat(this.state, Math.random);
    this.state = state;
    this.say('');
    this.scene.sleep();
    this.scene.run('CombatScene', { state, combat });
  }

  /** Abre el simulador de combate (no toca la partida). */
  private onSimulator(): void {
    this.scene.sleep();
    this.scene.run('SimulatorScene');
  }

  private newGame(): void {
    this.closeOverlay();
    this.state = createGame(Math.random);
    this.say('');
    this.render();
  }

  private onDrop(unit: UnitInstance, x: number, y: number): void {
    if (this.sellZone.getBounds().contains(x, y)) {
      this.act(canSellUnit(this.state, unit.instanceId), () => sellUnit(this.state, unit.instanceId));
      return;
    }
    const to = positionAt(x, y);
    if (!to) {
      this.render(); // soltada fuera de todo: vuelve a su lugar
      return;
    }
    this.act(canMoveUnit(this.state, unit.instanceId, to), () => moveUnit(this.state, unit.instanceId, to));
  }

  private say(text: string): void {
    this.message.setText(text);
  }

  // ── Dibujo ────────────────────────────────────────────────────────

  /** Lo que no cambia nunca: grilla, banca, zona de la tienda, botones y panel de detalle. */
  private drawStatic(): void {
    this.add.text(24, 20, 'Chesstoric', { fontFamily: FONT, fontSize: '30px', color: TEXT });
    makeButton(this, 262, 38, 140, 'Simulador', () => this.onSimulator(), { height: 30, fontSize: 15 });

    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        const { x, y } = cellCenter({ row, col });
        const shade = (row + col) % 2 === 0 ? 0x2c2620 : 0x26211c;
        this.add.rectangle(x, y, CELL - 4, CELL - 4, shade).setStrokeStyle(1, 0x3d352c);
      }
    }
    this.add.text(BOARD_X, BOARD_Y - 26, 'Frente ↑', { fontFamily: FONT, fontSize: '14px', color: MUTED });
    this.add.text(BENCH_X, BENCH_Y - 26, 'Banca', { fontFamily: FONT, fontSize: '16px', color: MUTED });
    for (let i = 0; i < BENCH_SIZE; i++) {
      const { x, y } = cellCenter({ bench: i });
      this.add.rectangle(x, y, CELL - 4, CELL - 4, 0x1f1b17).setStrokeStyle(1, 0x3d352c);
    }

    const shopW = SHOP_SIZE * CARD_W + (SHOP_SIZE - 1) * CARD_GAP;
    this.sellZone = this.add.rectangle(SHOP_X - 10, SHOP_Y - 10, shopW + 20, CARD_H + 20, 0x5a2a22, 0).setOrigin(0, 0);
    this.sellHint = this.add
      .text(640, SHOP_Y + CARD_H / 2, 'Soltá acá para vender', { fontFamily: FONT, fontSize: '24px', color: TEXT })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.buttons = {
      fight: makeButton(this, RIGHT_X, 110, BUTTON_W, '¡A combatir!', () => this.onFight(), { height: 52, fontSize: 21 }),
      reroll: makeButton(this, RIGHT_X, 172, BUTTON_W, `Refrescar (${REROLL_COST})`, () => this.onReroll()),
      xp: makeButton(this, RIGHT_X, 222, BUTTON_W, `Subir de Eternidad (${XP_BUY_COST})`, () => this.onBuyXp()),
      glory: makeButton(this, RIGHT_X, 272, BUTTON_W, 'Cobrar Gloria', () => this.onCollectGlory()),
      retreat: makeButton(this, RIGHT_X, 322, BUTTON_W, 'Retirada', () => this.onRetreat(), { accent: 0x9a6a4a }),
      oblivion: makeButton(this, RIGHT_X, 372, BUTTON_W, 'Olvido (rendirse)', () => this.onOblivion(), {
        accent: 0x8a3a30,
        height: 34,
        fontSize: 15,
      }),
    };

    this.add.rectangle(DETAIL_X, DETAIL_Y, DETAIL_W, DETAIL_H, PANEL).setOrigin(0, 0).setStrokeStyle(1, PANEL_EDGE);
    this.detail = this.add.text(DETAIL_X + 10, DETAIL_Y + 8, DEFAULT_DETAIL, {
      fontFamily: FONT,
      fontSize: '12px',
      color: TEXT,
      wordWrap: { width: DETAIL_W - 20 },
      lineSpacing: 2,
    });

    this.info = this.add
      .text(640, BENCH_Y + CELL + 14, '', { fontFamily: FONT, fontSize: '16px', color: TEXT })
      .setOrigin(0.5, 0);

    this.message = this.add
      .text(640, SHOP_Y - 26, '', { fontFamily: FONT, fontSize: '17px', color: RED, align: 'center', wordWrap: { width: 900 } })
      .setOrigin(0.5);
  }

  private showDetail(text: string | null): void {
    this.detail.setText(text ?? DEFAULT_DETAIL);
  }

  /** Redibuja todo lo que depende del estado. */
  private render(): void {
    for (const obj of this.layer) obj.destroy();
    this.layer = [];
    // Las fichas se recrean: lo que mostraba el mouse sobre una ficha vieja se limpia.
    this.info.setText('');
    this.showDetail(null);
    const { player, rival } = this.state;
    const vsRival = opponentOf(this.state) === 'rival';

    const need = xpToNext(player.eternity);
    const xpText = need === null ? 'máxima' : `${player.xp}/${need} XP`;
    this.text(1256, 16, `Lealtad ${player.loyalty}   ·   ${eternityLabel(player.eternity)} (${xpText})`, 19, TEXT).setOrigin(1, 0);
    this.text(1256, 44, `Vida ${player.hp}   ·   Rival ${rival.hp} (${eternityLabel(rival.eternity)})`, 16, MUTED).setOrigin(1, 0);
    this.text(640, 30, `Ronda ${this.state.round} · contra ${vsRival ? 'el rival' : 'los bandidos'}`, 20, GOLD).setOrigin(0.5);

    const extras = [`Gloria ${player.glory}`, `Resiliencia ${player.resilience}`];
    if (player.freeRerolls > 0) extras.push(`Refrescos gratis ${player.freeRerolls}`);
    this.text(24, 60, extras.join(' · '), 14, MUTED);

    this.text(BOARD_X + BOARD_COLS * CELL, BOARD_Y - 26, `Tablero ${player.board.length}/${player.eternity}`, 16, MUTED).setOrigin(1, 0);

    // Botones
    const b = this.buttons;
    b.fight.setText(vsRival ? '¡A combatir!' : 'Pelear contra bandidos');
    b.fight.setEnabled(!this.state.winner);
    b.reroll.setText(player.freeRerolls > 0 ? 'Refrescar (gratis)' : `Refrescar (${REROLL_COST})`);
    b.reroll.setEnabled(canReroll(this.state) === null);
    b.xp.setEnabled(canBuyXp(this.state) === null);
    b.glory.setText(player.glory > 0 ? `Cobrar Gloria (+${gloryToLoyalty(player.glory)})` : 'Cobrar Gloria');
    b.glory.setEnabled(canCollectGlory(this.state) === null);
    b.retreat.setVisible(vsRival);
    b.retreat.setEnabled(canRetreat(this.state) === null);
    b.oblivion.setText(this.confirmOblivion ? '¿Seguro? Tocá de nuevo' : 'Olvido (rendirse)');
    if (vsRival && onBrinkOfOblivion(player)) {
      this.text(RIGHT_X, 396, 'Al borde del Olvido: la próxima Retirada\nte saca de la partida.', 13, RED).setOrigin(0.5, 0).setAlign('center');
    }

    this.drawSynergies();
    this.drawReport();
    for (const unit of allUnits(player)) this.drawToken(unit);
    player.shop.forEach((defId, slot) => this.drawCard(defId, slot));
  }

  private text(x: number, y: number, value: string, size: number, color: string): GameObjects.Text {
    return this.track(this.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color }));
  }

  /** Rasgos del tablero; al pasar el mouse se ven los niveles. */
  private drawSynergies(): void {
    const counts = countTraits(this.state.player.board.map((u) => getUnit(u.defId)));
    let y = BOARD_Y;
    const shown = TRAITS.filter((t) => counts[t.id] > 0).sort(
      (a, b) => Number(activeTier(b.id, counts[b.id]) !== null) - Number(activeTier(a.id, counts[a.id]) !== null),
    );
    if (shown.length === 0) this.text(24, y, 'Sinergias: ubicá personajes\nen el tablero', 14, MUTED);
    for (const trait of shown) {
      const count = counts[trait.id];
      const tiers = trait.tiers.map((t) => t.count).join(' / ');
      const active = activeTier(trait.id, count) !== null;
      const label = this.text(24, y, `${trait.name}  ${count}  (${tiers})`, 15, active ? GOLD : MUTED);
      label.setInteractive({ useHandCursor: true });
      label.on('pointerover', () => this.showDetail(traitDetail(trait.id, count)));
      label.on('pointerout', () => this.showDetail(null));
      y += 23;
    }
  }

  /** Informe de batalla de Genio militar: última formación del rival y, con 4, sus cambios. */
  private drawReport(): void {
    const report = battleReport(this.state);
    if (!report) return;
    const x0 = 1010;
    const y0 = 428;
    this.track(this.add.rectangle(x0 - 10, y0 - 8, 270, 150, PANEL).setOrigin(0, 0).setStrokeStyle(1, PANEL_EDGE));
    const title = report.level >= 2 ? 'Inteligencia (Genio militar)' : 'Informe de batalla (Genio militar)';
    this.text(x0, y0, title, 13, GOLD);
    if (report.blocked) {
      this.text(x0, y0 + 24, 'Contraespionaje: el rival\noculta su formación.', 13, MUTED);
      return;
    }
    const cell = 18;
    const gx = x0;
    const gy = y0 + 22;
    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        this.track(this.add.rectangle(gx + col * cell, gy + row * cell, cell - 2, cell - 2, 0x2c2620).setOrigin(0, 0));
      }
    }
    for (const u of report.board) {
      if ('bench' in u.position) continue;
      // Visto desde tu lado: su fila 0 (el frente) queda abajo, cerca tuyo.
      const row = BOARD_ROWS - 1 - u.position.row;
      const col = BOARD_COLS - 1 - u.position.col;
      const cx = gx + col * cell + (cell - 2) / 2;
      const cy = gy + row * cell + (cell - 2) / 2;
      this.track(this.add.circle(cx, cy, 7, tokenColor(u.defId)).setStrokeStyle(1, tokenEdge(u.defId)));
      this.track(this.add.text(cx, cy, `${u.rank}`, { fontFamily: FONT, fontSize: '9px', color: '#ffffff' }).setOrigin(0.5));
    }
    const names = report.board.map((u) => `${getUnit(u.defId).name} (${rankLabel(u.rank)})`).join(', ');
    this.text(gx + 7 * cell + 8, gy, names || 'Tablero vacío', 10, MUTED).setWordWrapWidth(118);
    if (report.level >= 2) {
      const lines = [
        report.bought.length ? `Reclutó: ${report.bought.map((c) => c.name).join(', ')}` : '',
        report.sold.length ? `Vendió: ${report.sold.map((c) => c.name).join(', ')}` : '',
        report.upgraded.length ? `Mejoró: ${report.upgraded.map((c) => c.name).join(', ')}` : '',
      ].filter(Boolean);
      this.text(gx, gy + 4 * cell + 6, lines.join('\n') || 'Sin cambios desde el combate.', 11, TEXT).setWordWrapWidth(250);
    }
  }

  private drawToken(unit: UnitInstance): void {
    const def = getUnit(unit.defId);
    const { x, y } = cellCenter(unit.position);
    const circle = this.add.circle(0, 0, TOKEN_RADIUS, ERA_COLOR[def.era]).setStrokeStyle(3, COST_COLOR[def.cost]);
    const label = this.add.text(0, -6, initials(def.name), { fontFamily: FONT, fontSize: '20px', color: '#ffffff' }).setOrigin(0.5);
    const chevrons = drawChevrons(this, unit.rank);
    const token = this.add.container(x, y, [circle, label, chevrons]).setSize(CELL - 8, CELL - 8);
    token.setInteractive({ draggable: true, useHandCursor: true });
    const title = `${def.name} · ${rankLabel(unit.rank)}`;

    token.on('pointerover', () => {
      this.info.setText(title);
      this.showDetail(unitDetail(unit.defId, unit.rank));
    });
    token.on('pointerout', () => {
      this.info.setText('');
      this.showDetail(null);
    });
    token.on('dragstart', () => {
      token.setDepth(10);
      this.sellZone.setFillStyle(0x5a2a22, 0.85);
      this.sellHint.setText(`Soltá acá para vender a ${title} (+${sellValue(unit)} de Lealtad)`).setVisible(true);
    });
    token.on('drag', (_pointer: unknown, dragX: number, dragY: number) => token.setPosition(dragX, dragY));
    token.on('dragend', () => {
      this.sellZone.setFillStyle(0x5a2a22, 0);
      this.sellHint.setVisible(false);
      this.onDrop(unit, token.x, token.y);
    });
    this.track(token);
  }

  private drawCard(defId: string | null, slot: number): void {
    const x = SHOP_X + slot * (CARD_W + CARD_GAP);
    if (!defId) {
      this.track(this.add.rectangle(x, SHOP_Y, CARD_W, CARD_H, 0x1a1714).setOrigin(0, 0).setStrokeStyle(1, 0x3d352c));
      return;
    }
    const def = getUnit(defId);
    const owned = allUnits(this.state.player).filter((u) => u.defId === defId && u.rank === 1).length;
    const bg = this.add
      .rectangle(x, SHOP_Y, CARD_W, CARD_H, 0x2c2620)
      .setOrigin(0, 0)
      .setStrokeStyle(3, COST_COLOR[def.cost])
      .setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => {
      bg.setFillStyle(0x3a3128);
      this.showDetail(unitDetail(defId, null));
    });
    bg.on('pointerout', () => {
      bg.setFillStyle(0x2c2620);
      this.showDetail(null);
    });
    bg.on('pointerdown', () => this.onBuy(slot));
    const roles = def.roles.map(traitName).join(' · ');
    const origin = def.origin === 'mitico' ? 'Mítico' : traitName(def.origin);
    this.track(bg);
    this.track(this.add.circle(x + 18, SHOP_Y + 20, 8, ERA_COLOR[def.era]));
    this.text(x + 32, SHOP_Y + 9, def.name, 16, TEXT).setWordWrapWidth(CARD_W - 40);
    this.text(x + 10, SHOP_Y + 50, `${traitName(def.era)} · ${origin}\n${roles}`, 12, MUTED);
    this.text(x + CARD_W - 10, SHOP_Y + CARD_H - 8, `${def.cost} de Lealtad`, 13, TEXT).setOrigin(1, 1);
    if (owned >= 2) this.text(x + 10, SHOP_Y + CARD_H - 8, '¡Fusión!', 13, GREEN).setOrigin(0, 1);
    else if (owned === 1) this.text(x + 10, SHOP_Y + CARD_H - 8, '1 en tu equipo', 12, GREEN).setOrigin(0, 1);
  }

  private track<T extends GameObjects.GameObject>(obj: T): T {
    this.layer.push(obj);
    return obj;
  }

  // ── Ventanas ──────────────────────────────────────────────────────

  private closeOverlay(): void {
    for (const obj of this.overlay) obj.destroy();
    this.overlay = [];
  }

  /** Fondo oscuro que bloquea los clics y un panel centrado. */
  private openOverlay(width: number, height: number): { x: number; y: number } {
    this.closeOverlay();
    const shade = this.add.rectangle(0, 0, 1280, 720, 0x000000, 0.6).setOrigin(0, 0).setDepth(50).setInteractive();
    const panel = this.add.rectangle(640, 360, width, height, PANEL).setStrokeStyle(2, 0xc8963e).setDepth(51);
    this.overlay.push(shade, panel);
    return { x: 640 - width / 2, y: 360 - height / 2 };
  }

  private overlayText(x: number, y: number, value: string, size: number, color: string, width = 520): GameObjects.Text {
    const t = this.add
      .text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color, wordWrap: { width }, lineSpacing: 4 })
      .setDepth(52);
    this.overlay.push(t);
    return t;
  }

  private overlayButton(x: number, y: number, label: string, onClick: () => void): void {
    const btn = makeButton(this, x, y, 220, label, onClick);
    btn.bg.setDepth(52);
    btn.label.setDepth(53);
    this.overlay.push(btn.bg, btn.label);
  }

  /** Resumen de la ronda: resultado, daño, hazañas y lo que se cobró. */
  showSummary(report: RoundReport): void {
    const { x, y } = this.openOverlay(600, 420);
    const p = report.player;
    this.overlayText(x + 30, y + 24, `Ronda ${report.round} · ${RESULT_TITLE[p.result]}`, 26, p.result === 'win' ? GOLD : RED);
    this.overlayText(x + 30, y + 70, sideLines(report, p).join('\n'), 15, TEXT, 540);
    const r = report.rival;
    const rivalLine = report.vsBandits
      ? `El rival peleó contra sus bandidos: ${RESULT_TITLE[r.result].toLowerCase()}${r.damageTaken ? `, recibió ${r.damageTaken} de daño` : ''}.`
      : r.damageTaken > 0
        ? `El rival recibió ${r.damageTaken} de daño.`
        : 'El rival no recibió daño.';
    this.overlayText(x + 30, y + 330, rivalLine, 14, MUTED, 540);
    this.overlayButton(640, y + 390, 'Seguir', () => this.closeOverlay());
  }

  private showGameOver(): void {
    const { x, y } = this.openOverlay(560, 300);
    const s = this.state;
    const won = s.winner === 'player';
    const oblivion = !won && s.player.hp > 0;
    const title = won ? '¡Victoria!' : oblivion ? 'Olvido' : 'Derrota';
    const body = won
      ? `El rival cayó en la ronda ${s.round - 1}. Tu nombre queda en la historia.`
      : oblivion
        ? 'Abandonaste la partida: tu ejército queda en el olvido.'
        : `Caíste en la ronda ${s.round - 1}. El rival terminó con ${s.rival.hp} de vida.`;
    this.overlayText(x + 30, y + 30, title, 34, won ? GOLD : RED);
    this.overlayText(x + 30, y + 90, body, 17, TEXT, 500);
    this.overlayButton(640, y + 240, 'Jugar de nuevo', () => this.newGame());
  }
}

const RESULT_TITLE: Record<RoundSideReport['result'], string> = {
  win: 'Victoria',
  loss: 'Derrota',
  draw: 'Empate (se acabó el tiempo)',
  retreat: 'Retirada',
};

function sideLines(report: RoundReport, p: RoundSideReport): string[] {
  const lines: string[] = [];
  if (p.result !== 'retreat' && report.time > 0) lines.push(`Duración: ${report.time.toFixed(1)} s`);
  if (p.damageTaken > 0) lines.push(`Daño recibido: ${p.damageTaken}`);
  if (p.gloryFeats.length) {
    lines.push(`Gloria +${p.gloryGained}: ${p.gloryFeats.map((f) => `${f.name} (+${f.points})`).join(', ')}`);
  }
  if (p.resilienceFeats.length) {
    lines.push(`Resiliencia +${p.resilienceGained}: ${p.resilienceFeats.map((f) => `${f.name} (+${f.points})`).join(', ')}`);
  }
  if (p.gloryLost > 0) {
    lines.push(p.result === 'retreat' ? `Perdiste toda la Gloria sin cobrar (${p.gloryLost}).` : `Perdiste la mitad de la Gloria sin cobrar (${p.gloryLost}).`);
  }
  if (p.result === 'retreat') lines.push('La Resiliencia quedó a la mitad y la racha de derrotas se cortó.');
  if (p.revenge) lines.push(`Revancha: +${p.revenge.xp} XP de Eternidad y ${p.revenge.rerolls} refrescos gratis.`);
  if (p.honor) lines.push('Recompensa de honor: 1 refresco gratis.');
  if (p.isabelBonus) lines.push(`Patrona del Nuevo Mundo: +${p.isabelBonus} de Lealtad.`);
  lines.push(`Ingreso: +${p.income} de Lealtad y +2 XP de Eternidad.`);
  if (report.vsBandits) lines.push('Contra los bandidos no hay hazañas.');
  return lines;
}

function traitDetail(id: TraitId, count: number): string {
  const trait = TRAITS.find((t) => t.id === id)!;
  const lines = [`${trait.name} (${count})`, ''];
  for (const tier of trait.tiers) lines.push(`${count >= tier.count ? '●' : '○'} ${tier.count}: ${tier.text}`);
  if (id === 'oriental' || id === 'occidental') lines.push('', 'Los Míticos cuentan para los dos orígenes.');
  lines.push('', 'Se cuentan personajes distintos del tablero.');
  return lines.join('\n');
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
