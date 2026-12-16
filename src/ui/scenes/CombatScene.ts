import { GameObjects, Scene } from 'phaser';
import type { GameState } from '../../core/types';
import {
  ARENA_COLS,
  ARENA_ROWS,
  COMBAT_DT,
  MAX_COMBAT_TIME,
  combatResult,
  isBanished,
  stepCombat,
  type Combat,
  type CombatEvent,
  type Fighter,
  type Side,
} from '../../core/combat';
import { TRAITS } from '../../core/data/traits';
import { findUnitDef } from '../../core/data/units';
import { RETREAT_WINDOW } from '../../core/data/rules';
import { activeTier } from '../../core/synergies';
import { canRetreat, finishRound, opponentOf, retreatRound } from '../../core/round';
import { ARENA_VIEW } from '../layout';
import { FIGURE, FONT, GOLD, GREEN, MUTED, RED, TEXT, addBackground, addPanel, makeButton, makeFigure, type ButtonHandle } from '../theme';
import type { PlanningScene } from './PlanningScene';
import type { SimulatorScene } from './SimulatorScene';
import type { CombatResult } from '../../core/combat';

// Combate: corre el motor de core/combat.ts en tiempo real y lo dibuja.
// La escena no decide nada: pide pasos a stepCombat(), anima los eventos y, al terminar,
// cierra la ronda con finishRound() (o retreatRound() si el jugador se retira).

const VIEW = ARENA_VIEW;
const SPEEDS = [1, 2, 4] as const;

interface Token {
  container: GameObjects.Container;
  ring: GameObjects.Arc;
  /** Color del aro (costo, o rojo si es enemiga). */
  edge: number;
  hp: GameObjects.Rectangle;
  shield: GameObjects.Rectangle;
  resolve: GameObjects.Rectangle;
  gone: boolean;
}

interface Floater {
  text: GameObjects.Text;
  life: number;
}

/** Combate de la partida (con su estado) o del simulador (sin partida). */
export type CombatSceneData = { state: GameState; combat: Combat } | { sandbox: true; combat: Combat };

export class CombatScene extends Scene {
  /** Estado de la partida al empezar el combate (null en el simulador) y el combate en curso. */
  state: GameState | null = null;
  combat!: Combat;
  speed: number = 1;
  private tokens = new Map<string, Token>();
  private floaters: Floater[] = [];
  private accumulator = 0;
  private endTimer = -1;
  private done = false;
  private clock!: GameObjects.Text;
  private traitsText!: Record<Side, GameObjects.Text>;
  private retreatButton!: ButtonHandle;
  private speedButton!: ButtonHandle;
  private banner!: GameObjects.Text;

  constructor() {
    super('CombatScene');
  }

  init(data: CombatSceneData): void {
    this.state = 'state' in data ? data.state : null;
    this.combat = data.combat;
    this.tokens = new Map();
    this.floaters = [];
    this.accumulator = 0;
    this.endTimer = -1;
    this.done = false;
  }

  create(): void {
    const sandbox = this.state === null;
    const vsRival = this.state !== null && opponentOf(this.state) === 'rival';
    const title = this.state
      ? `Ronda ${this.state.round} · combate contra ${vsRival ? 'el rival' : 'los bandidos'}`
      : 'Simulador de combate';
    this.add.text(24, 18, 'Chesstoric', { fontFamily: FONT, fontSize: '32px', color: GOLD, stroke: '#1d140c', strokeThickness: 4 }).setDepth(1);
    this.add
      .text(640, 30, title, {
        fontFamily: FONT,
        fontSize: '20px',
        color: GOLD,
      })
      .setOrigin(0.5);

    addBackground(this);
    this.add.image(0, 0, 'board-arena').setOrigin(0, 0).setDepth(-50);
    const far = VIEW.toScreen(0, 0);
    const near = VIEW.toScreen(0, ARENA_ROWS);
    this.add.text(far.x, far.y - 24, vsRival || sandbox ? 'Rival' : 'Bandidos', { fontFamily: FONT, fontSize: '15px', color: RED });
    this.add.text(near.x, near.y + 26, sandbox ? 'Tu lado' : 'Tu ejército', { fontFamily: FONT, fontSize: '15px', color: GREEN });

    this.clock = this.add.text(1128, 96, '', { fontFamily: FONT, fontSize: '22px', color: TEXT }).setOrigin(0.5);
    this.speedButton = makeButton(this, 1128, 150, 220, `Velocidad ×${this.speed}`, () => this.cycleSpeed());
    this.retreatButton = makeButton(this, 1128, 204, 220, 'Retirada', () => this.onRetreat(), { accent: 0x9a6a4a });
    this.retreatButton.setVisible(vsRival);
    makeButton(this, 1128, 258, 220, 'Saltar al final', () => this.skip(), { height: 34, fontSize: 15 });
    this.add
      .text(1128, 284, `La Retirada se puede elegir\nen los primeros ${RETREAT_WINDOW} s.`, { fontFamily: FONT, fontSize: '12px', color: MUTED, align: 'center' })
      .setOrigin(0.5, 0)
      .setVisible(vsRival);

    addPanel(this, 12, 92, 292, 300);
    addPanel(this, 12, 400, 292, 306);
    this.traitsText = {
      enemy: this.add.text(34, 112, '', { fontFamily: FONT, fontSize: '12px', color: TEXT, lineSpacing: 2 }),
      player: this.add.text(34, 420, '', { fontFamily: FONT, fontSize: '12px', color: TEXT, lineSpacing: 2 }),
    };

    this.banner = this.add
      .text(640, VIEW.toScreen(ARENA_COLS / 2, ARENA_ROWS / 2).y, '', { fontFamily: FONT, fontSize: '52px', color: GOLD, stroke: '#1d140c', strokeThickness: 7 })
      .setOrigin(0.5)
      .setDepth(5000);

    this.syncTokens();
    this.drawTraits();
  }

  update(_time: number, delta: number): void {
    if (this.done) return;
    if (!this.combat.over) {
      this.accumulator += (Math.min(delta, 100) / 1000) * this.speed;
      while (this.accumulator >= COMBAT_DT && !this.combat.over) {
        this.accumulator -= COMBAT_DT;
        stepCombat(this.combat, Math.random);
        this.handleEvents(this.combat.events);
      }
      this.drawTraits();
    } else if (this.endTimer < 0) {
      this.showBanner();
      this.endTimer = 1400;
    } else {
      this.endTimer -= delta;
      if (this.endTimer <= 0) this.finish();
    }
    this.syncTokens(delta);
    this.updateFloaters(delta);
    const t = this.combat.time;
    this.clock.setText(`${t.toFixed(1)} s / ${MAX_COMBAT_TIME}`);
    this.retreatButton.setEnabled(this.state !== null && !this.combat.over && canRetreat(this.state, t) === null);
  }

  private cycleSpeed(): void {
    const i = SPEEDS.indexOf(this.speed as (typeof SPEEDS)[number]);
    this.speed = SPEEDS[(i + 1) % SPEEDS.length];
    this.speedButton.setText(`Velocidad ×${this.speed}`);
  }

  /** Termina el combate al instante (sin animar). */
  skip(): void {
    while (!this.combat.over) stepCombat(this.combat, Math.random);
    this.syncTokens();
  }

  private onRetreat(): void {
    if (!this.state || this.done || this.combat.over || canRetreat(this.state, this.combat.time) !== null) return;
    this.back(retreatRound(this.state, Math.random, this.combat.time));
  }

  private finish(): void {
    if (this.done) return;
    if (!this.state) {
      this.backToSimulator(combatResult(this.combat));
      return;
    }
    this.back(finishRound(this.state, combatResult(this.combat), Math.random));
  }

  private backToSimulator(result: CombatResult): void {
    this.done = true;
    const simulator = this.scene.get('SimulatorScene') as SimulatorScene;
    this.scene.wake('SimulatorScene');
    simulator.afterCombat(result);
    this.scene.stop();
  }

  private back(next: GameState): void {
    this.done = true;
    const planning = this.scene.get('PlanningScene') as PlanningScene;
    this.scene.wake('PlanningScene');
    planning.afterRound(next);
    this.scene.stop();
  }

  private showBanner(): void {
    const w = this.combat.winner;
    this.banner.setText(w === 'player' ? 'Victoria' : w === 'enemy' ? 'Derrota' : 'Empate');
    this.banner.setColor(w === 'player' ? GOLD : RED);
  }

  // ── Fichas ────────────────────────────────────────────────────────

  private syncTokens(delta = 1000): void {
    const t = this.combat.time;
    const ease = Math.min(1, delta / 120);
    for (const f of this.combat.fighters) {
      let token = this.tokens.get(f.id);
      if (!token) {
        if (!f.alive) continue;
        token = this.makeToken(f);
        this.tokens.set(f.id, token);
      }
      if (token.gone) continue;
      const target = figurePoint(f.cell.row, f.cell.col);
      const c = token.container;
      c.x += (target.x - c.x) * ease;
      c.y += (target.y - c.y) * ease;
      c.setScale(c.scale + (target.scale - c.scale) * ease);
      c.setDepth(10 + c.y);
      token.hp.width = 50 * Math.max(0, f.hp / f.maxHp);
      const shield = f.shields.reduce((sum, s) => (s.until > t ? sum + s.amount : sum), 0);
      token.shield.width = Math.min(50, (50 * shield) / f.maxHp);
      token.resolve.width = f.stats.maxResolve > 0 ? 50 * Math.min(1, f.resolve / f.stats.maxResolve) : 0;
      const converted = f.effects.some((e) => e.kind === 'convert' && e.until > t);
      token.ring.setStrokeStyle(4, converted ? 0x7ab0e0 : token.edge);
      c.setAlpha(isBanished(f, t) ? 0.2 : f.effects.some((e) => e.kind === 'silence' && e.until > t) ? 0.7 : 1);
      if (!f.alive) {
        token.gone = true;
        this.tweens.add({ targets: c, alpha: 0, scale: c.scale * 0.6, duration: 300, onComplete: () => c.destroy() });
      }
    }
  }

  private makeToken(f: Fighter): Token {
    const figure = makeFigure(this, f.defId, f.rank, f.side === 'enemy');
    const p = figurePoint(f.cell.row, f.cell.col);
    const top = -FIGURE.lift - FIGURE.token / 2 - 12;
    const barBg = this.add.rectangle(-25, top, 50, 7, 0x1d1a16).setOrigin(0, 0.5).setStrokeStyle(1, 0x000000);
    const hp = this.add.rectangle(-25, top, 50, 7, f.side === 'player' ? 0x6fbf5a : 0xd0563f).setOrigin(0, 0.5);
    const shield = this.add.rectangle(-25, top, 0, 7, 0xe8e8e8, 0.85).setOrigin(0, 0.5);
    const resolveBg = this.add.rectangle(-25, top + 6, 50, 4, 0x1d1a16).setOrigin(0, 0.5);
    const resolve = this.add.rectangle(-25, top + 6, 0, 4, 0x6fa8e0).setOrigin(0, 0.5);
    figure.container.add([barBg, hp, shield, resolveBg, resolve]);
    figure.container.disableInteractive();
    figure.container.setPosition(p.x, p.y).setScale(p.scale).setDepth(10 + p.y);
    const edge = figure.ring.strokeColor;
    return { container: figure.container, ring: figure.ring, edge, hp, shield, resolve, gone: false };
  }

  // ── Eventos ───────────────────────────────────────────────────────

  private handleEvents(events: readonly CombatEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'damage':
          this.float(e.target, `${e.amount}`, e.crit ? GOLD : e.ability ? '#8fc4ff' : '#ffffff', e.crit ? 18 : 14);
          break;
        case 'heal':
          this.float(e.target, `+${e.amount}`, GREEN, 14);
          break;
        case 'dodge':
          this.float(e.target, 'esquiva', MUTED, 12);
          break;
        case 'cast':
          this.float(e.source, abilityName(this.combat, e.source), GOLD, 13, -46);
          break;
        case 'passive':
          this.float(e.source, e.name, '#c9a0e0', 12, -46);
          break;
        case 'nullified':
          this.float(e.target, 'Duda metódica: ¡anulada!', '#c9a0e0', 12, -46);
          break;
        case 'banish':
          this.float(e.target, 'Desterrado', '#c9a0e0', 13);
          break;
        case 'convert':
          this.float(e.target, 'Convertido', '#7ab0e0', 13);
          break;
        case 'silence':
          this.float(e.target, 'Silenciado', MUTED, 12);
          break;
        default:
          break;
      }
    }
  }

  private float(fighterId: string, value: string, color: string, size: number, offset = -30): void {
    const f = this.combat.fighters.find((x) => x.id === fighterId);
    if (!f) return;
    const p = figurePoint(f.cell.row, f.cell.col);
    const x = p.x;
    const y = p.y - FIGURE.lift * p.scale;
    const text = this.add
      .text(x + (Math.random() - 0.5) * 16, y + offset, value, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#1d1a16', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(4000);
    this.floaters.push({ text, life: 900 });
  }

  private updateFloaters(delta: number): void {
    for (const f of this.floaters) {
      f.life -= delta;
      f.text.y -= delta * 0.03;
      f.text.setAlpha(Math.max(0, f.life / 900));
      if (f.life <= 0) f.text.destroy();
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private drawTraits(): void {
    for (const side of ['enemy', 'player'] as const) {
      const counts = this.combat.traits[side];
      const lines = [side === 'player' ? 'Tus sinergias' : 'Sinergias rivales', ''];
      for (const trait of TRAITS) {
        const n = counts[trait.id] ?? 0;
        if (n === 0) continue;
        const tier = activeTier(trait.id, n);
        lines.push(`${tier ? '●' : '○'} ${trait.name} ${n}${tier ? ` — ${tier.text}` : ''}`);
      }
      if (lines.length === 2) lines.push('Ninguna');
      this.traitsText[side].setText(lines.join('\n')).setWordWrapWidth(250);
    }
  }
}

/** Dónde apoya una figura en la arena y a qué escala. */
export function figurePoint(row: number, col: number): { x: number; y: number; scale: number } {
  const c = VIEW.cellCenter(row, col);
  return { x: c.x, y: c.y + 6, scale: VIEW.scaleAt(row) };
}

function abilityName(c: Combat, fighterId: string): string {
  const f = c.fighters.find((x) => x.id === fighterId);
  return (f && findUnitDef(f.defId)?.ability.name) ?? '';
}
