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
import { PLANNING_VIEW } from '../layout';
import {
  COST_COLOR,
  FIGURE,
  FONT,
  GOLD,
  GREEN,
  MUTED,
  RED,
  TEXT,
  addBackground,
  addPanel,
  makeButton,
  makeFigure,
  preloadArt,
  tokenColor,
  tokenEdge,
  traitName,
  unitDetail,
  type ButtonHandle,
} from '../theme';

// Planificación: tablero de 4 × 7, banca de 9, tienda de 5, economía y botón de combate.
// La escena nunca cambia el estado a mano: evento → función de core/ → nuevo estado → render().

const CELL = 76;
const VIEW = PLANNING_VIEW;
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
const DETAIL_Y = 310;
const DETAIL_W = 270;
const DETAIL_H = 276;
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
  private highlight!: GameObjects.Graphics;

  constructor() {
    super('PlanningScene');
  }

  preload(): void {
    preloadArt(this);
  }

  /** Punto de pantalla de un lugar del tablero o la banca (lo usan los tests e2e para apuntar). */
  screenPoint(pos: Position): { x: number; y: number } {
    return cellCenter(pos);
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
    addBackground(this);
    this.add.image(0, 0, 'board-planning').setOrigin(0, 0).setDepth(-50);
    this.add.image(BENCH_X - 8, BENCH_Y - 8, 'bench').setOrigin(0, 0).setDepth(-50);
    this.add.text(24, 18, 'Chesstoric', { fontFamily: FONT, fontSize: '32px', color: GOLD, stroke: '#1d140c', strokeThickness: 4 });
    makeButton(this, 268, 38, 140, 'Simulador', () => this.onSimulator(), { height: 32, fontSize: 15 });
    this.highlight = this.add.graphics().setDepth(1);

    const front = VIEW.toScreen(0, 0);
    this.add.text(front.x, front.y - 26, 'Frente ↑', { fontFamily: FONT, fontSize: '14px', color: MUTED });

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

    addPanel(this, DETAIL_X, DETAIL_Y, DETAIL_W, DETAIL_H);
    this.detail = this.add.text(DETAIL_X + 22, DETAIL_Y + 20, DEFAULT_DETAIL, {
      fontFamily: FONT,
      fontSize: '12px',
      color: TEXT,
      wordWrap: { width: DETAIL_W - 44 },
      lineSpacing: 1,
    });

    this.info = this.add
      .text(640, BENCH_Y + CELL + 12, '', { fontFamily: FONT, fontSize: '16px', color: GOLD, stroke: '#1d140c', strokeThickness: 3 })
      .setOrigin(0.5, 0);

    this.message = this.add
      .text(640, SHOP_Y - 24, '', { fontFamily: FONT, fontSize: '17px', color: RED, align: 'center', wordWrap: { width: 900 }, stroke: '#1d140c', strokeThickness: 3 })
      .setDepth(30)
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

    const corner = VIEW.toScreen(BOARD_COLS, 0);
    this.text(corner.x, corner.y - 26, `Tablero ${player.board.length}/${player.eternity}`, 16, MUTED).setOrigin(1, 0);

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
    const x0 = 1004;
    const y0 = 430;
    this.track(addPanel(this, x0 - 14, y0 - 12, 276, 158));
    const title = report.level >= 2 ? 'Inteligencia (Genio militar)' : 'Informe de batalla (Genio militar)';
    this.text(x0 + 6, y0 + 4, title, 13, GOLD);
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
    const base = figureBase(unit.position);
    const figure = makeFigure(this, unit.defId, unit.rank);
    const token = figure.container.setPosition(base.x, base.y).setScale(base.scale).setDepth(10 + base.y);
    this.input.setDraggable(token);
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
      token.setDepth(1000).setScale(1.05);
      this.sellZone.setFillStyle(0x5a2a22, 0.85);
      this.sellHint.setText(`Soltá acá para vender a ${title} (+${sellValue(unit)} de Lealtad)`).setVisible(true);
    });
    token.on('drag', (pointer: { x: number; y: number }, dragX: number, dragY: number) => {
      token.setPosition(dragX, dragY);
      this.drawHighlight(pointer.x, pointer.y);
    });
    token.on('dragend', (pointer: { x: number; y: number }) => {
      this.sellZone.setFillStyle(0x5a2a22, 0);
      this.sellHint.setVisible(false);
      this.highlight.clear();
      this.onDrop(unit, pointer.x, pointer.y);
    });
    this.track(token);
  }

  /** Resalta la casilla del tablero o de la banca bajo el puntero mientras se arrastra. */
  private drawHighlight(x: number, y: number): void {
    const g = this.highlight.clear();
    const pos = positionAt(x, y);
    if (!pos) return;
    g.lineStyle(3, 0xffe28a, 0.9).fillStyle(0xffe28a, 0.18);
    if ('bench' in pos) {
      const c = cellCenter(pos);
      g.fillRect(c.x - CELL / 2 + 4, c.y - CELL / 2 + 4, CELL - 8, CELL - 8).strokeRect(c.x - CELL / 2 + 4, c.y - CELL / 2 + 4, CELL - 8, CELL - 8);
      return;
    }
    const pts = VIEW.cellCorners(pos.row, pos.col);
    g.fillPoints(pts, true).strokePoints(pts, true);
  }

  private drawCard(defId: string | null, slot: number): void {
    const x = SHOP_X + slot * (CARD_W + CARD_GAP);
    if (!defId) {
      this.track(this.add.nineslice(x, SHOP_Y, 'card', undefined, CARD_W, CARD_H, 10, 10, 10, 10).setOrigin(0, 0).setAlpha(0.35));
      return;
    }
    const def = getUnit(defId);
    const owned = allUnits(this.state.player).filter((u) => u.defId === defId && u.rank === 1).length;
    const bg = this.add
      .nineslice(x, SHOP_Y, 'card', undefined, CARD_W, CARD_H, 10, 10, 10, 10)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => {
      bg.setTint(0xffe9b0);
      this.showDetail(unitDetail(defId, null));
    });
    bg.on('pointerout', () => {
      bg.clearTint();
      this.showDetail(null);
    });
    bg.on('pointerdown', () => this.onBuy(slot));
    this.track(bg);
    // retrato con marco del color del costo
    this.track(this.add.rectangle(x + 8, SHOP_Y + 9, 60, 60).setOrigin(0, 0).setStrokeStyle(3, COST_COLOR[def.cost]));
    this.track(this.add.image(x + 38, SHOP_Y + 39, `portrait-${defId}`).setDisplaySize(56, 56));
    const origin = def.origin === 'mitico' ? 'Mítico' : traitName(def.origin);
    this.text(x + 74, SHOP_Y + 8, def.name, 13, TEXT).setWordWrapWidth(CARD_W - 80);
    this.text(x + 74, SHOP_Y + 42, [traitName(def.era), origin, ...def.roles.map(traitName)].join('\n'), 10, MUTED).setLineSpacing(-1);
    // gema del costo
    this.track(this.add.circle(x + CARD_W - 16, SHOP_Y + CARD_H - 16, 11, COST_COLOR[def.cost]).setStrokeStyle(2, 0xe8c46a));
    this.text(x + CARD_W - 16, SHOP_Y + CARD_H - 16, `${def.cost}`, 14, '#ffffff').setOrigin(0.5);
    if (owned >= 2) this.text(x + 10, SHOP_Y + CARD_H - 10, '¡Fusión!', 12, GREEN).setOrigin(0, 1);
    else if (owned === 1) this.text(x + 10, SHOP_Y + CARD_H - 10, '1 tuyo', 11, GREEN).setOrigin(0, 1);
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
    const shade = this.add.rectangle(0, 0, 1280, 720, 0x000000, 0.6).setOrigin(0, 0).setDepth(6000).setInteractive();
    const panel = addPanel(this, 640 - width / 2, 360 - height / 2, width, height).setDepth(6001);
    this.overlay.push(shade, panel);
    return { x: 640 - width / 2, y: 360 - height / 2 };
  }

  private overlayText(x: number, y: number, value: string, size: number, color: string, width = 520): GameObjects.Text {
    const t = this.add
      .text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color, wordWrap: { width }, lineSpacing: 4 })
      .setDepth(6002);
    this.overlay.push(t);
    return t;
  }

  private overlayButton(x: number, y: number, label: string, onClick: () => void): void {
    const btn = makeButton(this, x, y, 220, label, onClick);
    btn.bg.setDepth(6002);
    btn.label.setDepth(6003);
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
  return VIEW.cellCenter(pos.row, pos.col);
}

/** Dónde apoya la figura y a qué escala: en el tablero, sobre la casilla; en la banca, al fondo del lugar. */
function figureBase(pos: Position): { x: number; y: number; scale: number } {
  if ('bench' in pos) {
    const c = cellCenter(pos);
    return { x: c.x, y: c.y + FIGURE.lift / 2 - 2, scale: 0.92 };
  }
  const c = VIEW.cellCenter(pos.row, pos.col);
  return { x: c.x, y: c.y + 6, scale: VIEW.scaleAt(pos.row) };
}

/** Lugar del tablero o de la banca bajo un punto, o null si no hay ninguno. */
export function positionAt(x: number, y: number): Position | null {
  const cell = VIEW.cellAt(x, y);
  if (cell) return cell;
  const bench = Math.floor((x - BENCH_X) / CELL);
  if (y >= BENCH_Y && y < BENCH_Y + CELL && x >= BENCH_X && bench >= 0 && bench < BENCH_SIZE) {
    return { bench };
  }
  return null;
}
