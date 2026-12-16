import { GameObjects, Scene } from 'phaser';
import type { Rank } from '../../core/types';
import { UNITS, findUnitDef, RANK_MULTIPLIER } from '../../core/data/units';
import { BANDITS } from '../../core/data/bandits';
import { RANK_NAMES } from '../../core/data/rules';
import { ARENA_COLS, ARENA_ROWS, toArena, type CombatResult } from '../../core/combat';
import {
  createSandbox,
  placeUnit,
  removeUnit,
  runBatch,
  sandboxCombat,
  setSide,
  swapSides,
  unitAtArena,
  type Sandbox,
} from '../../core/sandbox';
import { ARENA_LAYOUT, cellCenter } from './CombatScene';
import type { PlanningScene } from './PlanningScene';
import {
  COST_COLOR,
  FONT,
  GOLD,
  GREEN,
  MUTED,
  PANEL,
  PANEL_EDGE,
  RED,
  TEXT,
  displayName,
  drawChevrons,
  initials,
  makeButton,
  tokenColor,
  tokenEdge,
  unitDetail,
  type ButtonHandle,
} from '../theme';

// Simulador de combate: armás los dos lados con cualquier personaje, bandido y rango, y los
// mirás pelear (usa la misma CombatScene que la partida) o corrés 100 combates para ver
// porcentajes. No toca la partida en curso.

const { cell: CELL, x: ARENA_X, y: ARENA_Y } = ARENA_LAYOUT;
const BATCH_RUNS = 100;
const PALETTE_X = 16;
const PALETTE_Y = 92;
const PALETTE_W = 168;
const PALETTE_H = 26;
const RIGHT_X = 1128;

export class SimulatorScene extends Scene {
  /** El armado actual. Público para los tests e2e; se conserva entre visitas. */
  sandbox: Sandbox = createSandbox();
  selected = 'wallace';
  rank: Rank = 1;
  private layer: GameObjects.GameObject[] = [];
  private results!: GameObjects.Text;
  private detail!: GameObjects.Text;
  private rankButtons: ButtonHandle[] = [];
  private lastResult = '';

  constructor() {
    super('SimulatorScene');
  }

  create(): void {
    this.layer = [];
    this.add.text(24, 20, 'Chesstoric', { fontFamily: FONT, fontSize: '30px', color: TEXT });
    this.add.text(640, 30, 'Simulador de combate', { fontFamily: FONT, fontSize: '20px', color: GOLD }).setOrigin(0.5);
    this.add
      .text(640, 62, 'Elegí un personaje y un rango, y tocá una casilla para ubicarlo. Tocá una unidad para sacarla.', {
        fontFamily: FONT,
        fontSize: '13px',
        color: MUTED,
      })
      .setOrigin(0.5);

    // Arena: tocar una casilla pone o saca una unidad.
    for (let row = 0; row < ARENA_ROWS; row++) {
      for (let col = 0; col < ARENA_COLS; col++) {
        const { x, y } = cellCenter(row, col);
        const enemySide = row < ARENA_ROWS / 2;
        const shade = (row + col) % 2 === 0 ? 0x2c2620 : 0x26211c;
        const rect = this.add
          .rectangle(x, y, CELL - 3, CELL - 3, enemySide ? shade - 0x050000 : shade)
          .setStrokeStyle(1, 0x3d352c)
          .setInteractive({ useHandCursor: true });
        rect.on('pointerdown', () => this.onCell(row, col));
        rect.on('pointerover', () => rect.setStrokeStyle(2, 0xc8963e));
        rect.on('pointerout', () => rect.setStrokeStyle(1, 0x3d352c));
      }
    }
    const mid = ARENA_Y + (ARENA_ROWS / 2) * CELL;
    this.add.line(0, 0, ARENA_X - 6, mid, ARENA_X + ARENA_COLS * CELL + 6, mid, 0xc8963e, 0.5).setOrigin(0, 0);
    this.add.text(ARENA_X, ARENA_Y - 24, 'Rival', { fontFamily: FONT, fontSize: '15px', color: RED });
    this.add.text(ARENA_X, ARENA_Y + ARENA_ROWS * CELL + 6, 'Tu lado', { fontFamily: FONT, fontSize: '15px', color: GREEN });

    // Paleta: 15 personajes y 3 bandidos.
    const ids = [...UNITS.map((u) => u.id), ...BANDITS.map((b) => b.id)];
    ids.forEach((id, i) => {
      const x = PALETTE_X + (i % 2) * (PALETTE_W + 6);
      const y = PALETTE_Y + Math.floor(i / 2) * (PALETTE_H + 4);
      const def = findUnitDef(id);
      const bg = this.add
        .rectangle(x, y, PALETTE_W, PALETTE_H, 0x2c2620)
        .setOrigin(0, 0)
        .setStrokeStyle(2, def ? COST_COLOR[def.cost] : 0x5b5348)
        .setInteractive({ useHandCursor: true });
      this.add.circle(x + 12, y + PALETTE_H / 2, 6, tokenColor(id));
      this.add.text(x + 24, y + 5, displayName(id), { fontFamily: FONT, fontSize: '13px', color: TEXT });
      bg.on('pointerdown', () => {
        this.selected = id;
        this.render();
      });
    });

    const rankY = PALETTE_Y + 9 * (PALETTE_H + 4) + 18;
    this.rankButtons = ([1, 2, 3] as const).map((r, i) =>
      makeButton(this, PALETTE_X + 56 + i * 116, rankY, 108, RANK_NAMES[r], () => {
        this.rank = r;
        this.render();
      }, { height: 32, fontSize: 15 }),
    );
    this.add.rectangle(PALETTE_X, rankY + 26, 344, 280, PANEL).setOrigin(0, 0).setStrokeStyle(1, PANEL_EDGE);
    this.detail = this.add.text(PALETTE_X + 10, rankY + 34, '', {
      fontFamily: FONT,
      fontSize: '12px',
      color: TEXT,
      wordWrap: { width: 324 },
      lineSpacing: 2,
    });

    makeButton(this, RIGHT_X, 110, 236, 'Mirar el combate', () => this.onWatch(), { height: 52, fontSize: 20 });
    makeButton(this, RIGHT_X, 172, 236, `Simular ${BATCH_RUNS} veces`, () => this.onBatch());
    makeButton(this, RIGHT_X, 222, 236, 'Usar mi tablero abajo', () => this.onCopyBoard('player'));
    makeButton(this, RIGHT_X, 272, 236, 'Usar mi tablero arriba', () => this.onCopyBoard('enemy'));
    makeButton(this, RIGHT_X, 322, 236, 'Intercambiar lados', () => this.update_(swapSides(this.sandbox)));
    makeButton(this, RIGHT_X, 372, 236, 'Limpiar', () => this.update_(createSandbox()), { height: 34, fontSize: 15 });
    makeButton(this, RIGHT_X, 420, 236, 'Volver a la partida', () => this.onBack(), { height: 38, accent: 0x9a6a4a });

    this.add.rectangle(996, 452, 268, 252, PANEL).setOrigin(0, 0).setStrokeStyle(1, PANEL_EDGE);
    this.results = this.add.text(1006, 462, '', {
      fontFamily: FONT,
      fontSize: '13px',
      color: TEXT,
      wordWrap: { width: 248 },
      lineSpacing: 3,
    });

    this.render();
  }

  /** Vuelve de CombatScene con el resultado del combate mirado. */
  afterCombat(result: CombatResult): void {
    const title = result.winner === 'player' ? 'Victoria' : result.winner === 'enemy' ? 'Derrota' : 'Empate';
    const survivors = result.winner === 'enemy' ? result.enemy.survivors : result.player.survivors;
    const names = survivors.map((u) => displayName(u.defId)).join(', ');
    this.lastResult = [
      `Último combate: ${title} en ${result.time.toFixed(1)} s.`,
      result.winner !== 'draw' && names ? `Quedaron en pie: ${names}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
    this.render();
  }

  private update_(sandbox: Sandbox): void {
    this.sandbox = sandbox;
    this.render();
  }

  private onCell(row: number, col: number): void {
    const cell = { row, col };
    this.update_(
      unitAtArena(this.sandbox, cell)
        ? removeUnit(this.sandbox, cell)
        : placeUnit(this.sandbox, cell, this.selected, this.rank),
    );
  }

  private onWatch(): void {
    if (this.sandbox.player.length === 0 && this.sandbox.enemy.length === 0) {
      this.lastResult = 'Ubicá unidades en los dos lados para simular.';
      this.render();
      return;
    }
    this.scene.sleep();
    this.scene.run('CombatScene', { sandbox: true, combat: sandboxCombat(this.sandbox) });
  }

  private onBatch(): void {
    if (this.sandbox.player.length === 0 || this.sandbox.enemy.length === 0) {
      this.lastResult = 'Ubicá unidades en los dos lados para simular.';
      this.render();
      return;
    }
    const s = runBatch(this.sandbox, BATCH_RUNS, Math.random);
    const pct = (n: number) => `${Math.round((n / s.runs) * 100)}%`;
    this.lastResult = [
      `${s.runs} combates:`,
      `Ganás ${pct(s.wins)} · Perdés ${pct(s.losses)} · Empate ${pct(s.draws)}`,
      `Duración promedio: ${s.avgTime} s`,
      s.wins ? `Cuando ganás quedan ${s.avgSurvivorsOnWin} en pie` : '',
      s.losses ? `Cuando perdés le quedan ${s.avgSurvivorsOnLoss} al rival` : '',
      s.swiftWins ? `Victorias fulminantes (< 10 s): ${pct(s.swiftWins)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    this.render();
  }

  private onCopyBoard(side: 'player' | 'enemy'): void {
    const planning = this.scene.get('PlanningScene') as PlanningScene;
    const board = planning.state.player.board;
    if (board.length === 0) {
      this.lastResult = 'Tu tablero de la partida está vacío.';
      this.render();
      return;
    }
    this.update_(setSide(this.sandbox, side, board));
  }

  private onBack(): void {
    this.scene.stop();
    this.scene.wake('PlanningScene');
  }

  private render(): void {
    for (const obj of this.layer) obj.destroy();
    this.layer = [];

    for (const side of ['player', 'enemy'] as const) {
      for (const unit of this.sandbox[side]) {
        if (!('row' in unit.position)) continue;
        const cell = toArena(side, unit.position);
        const { x, y } = cellCenter(cell.row, cell.col);
        const circle = this.add
          .circle(0, 0, 24, tokenColor(unit.defId))
          .setStrokeStyle(3, side === 'enemy' ? 0xb04a3a : tokenEdge(unit.defId));
        const label = this.add
          .text(0, -5, initials(displayName(unit.defId)), { fontFamily: FONT, fontSize: '16px', color: '#ffffff' })
          .setOrigin(0.5);
        const parts: GameObjects.GameObject[] = [circle, label, drawChevrons(this, unit.rank, 6, 0.75)];
        this.layer.push(this.add.container(x, y, parts).setDepth(5));
      }
    }

    // Paleta: marca el elegido.
    const ids = [...UNITS.map((u) => u.id), ...BANDITS.map((b) => b.id)];
    const i = ids.indexOf(this.selected);
    const px = PALETTE_X + (i % 2) * (PALETTE_W + 6);
    const py = PALETTE_Y + Math.floor(i / 2) * (PALETTE_H + 4);
    this.layer.push(this.add.rectangle(px - 2, py - 2, PALETTE_W + 4, PALETTE_H + 4).setOrigin(0, 0).setStrokeStyle(3, 0xffe28a));
    this.rankButtons.forEach((b, r) => b.bg.setStrokeStyle(r + 1 === this.rank ? 4 : 2, r + 1 === this.rank ? 0xffe28a : 0xc8963e));

    this.detail.setText(detailFor(this.selected, this.rank));
    const counts = `Tu lado: ${this.sandbox.player.length} · Rival: ${this.sandbox.enemy.length}`;
    this.results.setText([counts, '', this.lastResult].join('\n'));
  }
}

function detailFor(id: string, rank: Rank): string {
  if (findUnitDef(id)) return unitDetail(id, rank);
  const bandit = BANDITS.find((b) => b.id === id)!;
  const st = bandit.baseStats;
  const mult = RANK_MULTIPLIER[rank];
  return [
    `${bandit.name} · ${RANK_NAMES[rank]}`,
    'Rival de las rondas 1 a 3. Sin rasgos, habilidad ni pasiva.',
    '',
    `Vida ${Math.round(st.maxHp * mult)} · Ataque ${Math.round(st.attack * mult)} · Armadura ${st.armor}`,
    `Velocidad ${st.attackSpeed} · Alcance ${st.range}`,
  ].join('\n');
}
