import { GameObjects, Scene } from 'phaser';
import type { Rank } from '../../core/types';
import { UNITS, findUnitDef, RANK_MULTIPLIER } from '../../core/data/units';
import { BANDITS } from '../../core/data/bandits';
import { RANK_NAMES } from '../../core/data/rules';
import { toArena, type CombatResult } from '../../core/combat';
import {
  createSandbox,
  placeUnit,
  removeUnit,
  runBatch,
  sandboxCombat,
  setArena,
  setSide,
  swapSides,
  unitAtArena,
  type Sandbox,
} from '../../core/sandbox';
import { world } from '../../ui3d/world';
import { ARENAS, difficultyStars, getArena } from '../../core/data/arenas';
import { arenaDetail } from './PlanningScene';
import type { PlanningScene } from './PlanningScene';
import {
  COST_COLOR,
  FONT,
  GOLD,
  GREEN,
  MUTED,
  RED,
  TEXT,
  addPanel,
  displayName,
  makeButton,
  unitDetail,
  type ButtonHandle,
} from '../theme';

// Simulador de combate: armás los dos lados con cualquier personaje, bandido y rango, y los
// mirás pelear (usa la misma CombatScene que la partida) o corrés 100 combates para ver
// porcentajes. No toca la partida en curso.

const BATCH_RUNS = 100;
const PALETTE_X = 12;
const PALETTE_Y = 92;
const PALETTE_W = 142;
const PALETTE_H = 26;
const RANK_Y = PALETTE_Y + 9 * (PALETTE_H + 4) + 18;
const PALETTE_IDS = [...UNITS.map((u) => u.id), ...BANDITS.map((b) => b.id)];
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
  private arenaButton!: ButtonHandle;
  private lastResult = '';

  constructor() {
    super('SimulatorScene');
  }

  /** Puntos de pantalla para los tests e2e: casilla de la arena, entrada de la paleta y rango. */
  arenaPoint(row: number, col: number): { x: number; y: number } {
    return world().spotScreen({ row, col });
  }

  palettePoint(index: number): { x: number; y: number } {
    return { x: PALETTE_X + (index % 2) * (PALETTE_W + 6) + PALETTE_W / 2, y: PALETTE_Y + Math.floor(index / 2) * (PALETTE_H + 4) + PALETTE_H / 2 };
  }

  rankPoint(rank: Rank): { x: number; y: number } {
    return { x: PALETTE_X + 48 + (rank - 1) * 98, y: RANK_Y };
  }

  create(): void {
    this.layer = [];
    this.events.on('wake', () => this.render(true));
    this.add.text(24, 18, 'Chesstoric', { fontFamily: FONT, fontSize: '32px', color: GOLD, stroke: '#1d140c', strokeThickness: 4 });
    this.add.text(640, 30, 'Simulador de combate', { fontFamily: FONT, fontSize: '20px', color: GOLD }).setOrigin(0.5);
    this.add
      .text(640, 62, 'Elegí un personaje y un rango, y tocá una casilla para ubicarlo. Tocá una casilla ocupada para sacarlo.', {
        fontFamily: FONT,
        fontSize: '13px',
        color: MUTED,
      })
      .setOrigin(0.5);

    // Arena 3D: tocar una casilla pone o saca una unidad; al pasar el mouse se resalta.
    this.input.on('pointermove', (pointer: { x: number; y: number }) => {
      const cell = world().cellAt(pointer.x, pointer.y);
      world().highlight(cell, cell && cell.row < 4 ? 0xff9a7a : 0xffe28a);
    });
    this.input.on('pointerdown', (pointer: { x: number; y: number }, over: unknown[]) => {
      if (over.length > 0) return; // tocó un botón o la paleta
      const cell = world().cellAt(pointer.x, pointer.y);
      if (cell) this.onCell(cell.row, cell.col);
    });
    const far = world().spotScreen({ row: 0, col: 0 });
    const near = world().spotScreen({ row: 7, col: 0 });
    this.add.text(far.x - 60, far.y - 34, 'Rival', { fontFamily: FONT, fontSize: '15px', color: RED });
    this.add.text(near.x - 80, near.y + 30, 'Tu lado', { fontFamily: FONT, fontSize: '15px', color: GREEN });

    // Paleta: 15 personajes y 3 bandidos, con su retrato.
    PALETTE_IDS.forEach((id, i) => {
      const x = PALETTE_X + (i % 2) * (PALETTE_W + 6);
      const y = PALETTE_Y + Math.floor(i / 2) * (PALETTE_H + 4);
      const def = findUnitDef(id);
      const bg = this.add
        .nineslice(x, y, 'card', undefined, PALETTE_W, PALETTE_H, 6, 6, 6, 6)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      this.add.image(x + 14, y + PALETTE_H / 2, `portrait-${id}`).setDisplaySize(20, 20);
      this.add.rectangle(x + 14, y + PALETTE_H / 2, 21, 21).setStrokeStyle(2, def ? COST_COLOR[def.cost] : 0x8a8577);
      this.add.text(x + 28, y + 6, displayName(id), { fontFamily: FONT, fontSize: '12px', color: TEXT });
      bg.on('pointerdown', () => {
        this.selected = id;
        this.render();
      });
    });

    this.rankButtons = ([1, 2, 3] as const).map((r) => {
      const p = this.rankPoint(r);
      return makeButton(this, p.x, p.y, 92, RANK_NAMES[r], () => {
        this.rank = r;
        this.render();
      }, { height: 32, fontSize: 14 });
    });
    addPanel(this, PALETTE_X, RANK_Y + 22, 292, 306);
    this.detail = this.add.text(PALETTE_X + 22, RANK_Y + 40, '', {
      fontFamily: FONT,
      fontSize: '12px',
      color: TEXT,
      wordWrap: { width: 250 },
      lineSpacing: 2,
    });

    makeButton(this, RIGHT_X, 104, 236, 'Mirar el combate', () => this.onWatch(), { height: 48, fontSize: 20 });
    makeButton(this, RIGHT_X, 160, 236, `Simular ${BATCH_RUNS} veces`, () => this.onBatch());
    this.arenaButton = makeButton(this, RIGHT_X, 208, 236, '', () => this.onNextArena(), { height: 40, fontSize: 15 });
    this.arenaButton.bg.on('pointerover', () => this.detail.setText(arenaDetail(getArena(this.sandbox.arena))));
    this.arenaButton.bg.on('pointerout', () => this.detail.setText(detailFor(this.selected, this.rank)));
    makeButton(this, RIGHT_X, 256, 236, 'Usar mi tablero abajo', () => this.onCopyBoard('player'), { height: 38, fontSize: 15 });
    makeButton(this, RIGHT_X, 300, 236, 'Usar mi tablero arriba', () => this.onCopyBoard('enemy'), { height: 38, fontSize: 15 });
    makeButton(this, RIGHT_X, 344, 236, 'Intercambiar lados', () => this.update_(swapSides(this.sandbox)), { height: 38, fontSize: 15 });
    makeButton(this, RIGHT_X, 386, 236, 'Limpiar', () => this.update_(createSandbox(this.sandbox.arena)), { height: 32, fontSize: 14 });
    makeButton(this, RIGHT_X, 424, 236, 'Volver a la partida', () => this.onBack(), { height: 34, accent: 0x9a6a4a, fontSize: 15 });

    addPanel(this, 992, 448, 276, 258);
    this.results = this.add.text(1014, 470, '', {
      fontFamily: FONT,
      fontSize: '13px',
      color: TEXT,
      wordWrap: { width: 236 },
      lineSpacing: 3,
    });

    this.render(true);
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

  /** Pasa a la arena siguiente (las 10 batallas y el campo abierto). */
  onNextArena(): void {
    const i = ARENAS.findIndex((a) => a.id === this.sandbox.arena);
    this.update_(setArena(this.sandbox, ARENAS[(i + 1) % ARENAS.length].id));
  }

  onCell(row: number, col: number): void {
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
    world().highlight(null);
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
    world().highlight(null);
    this.scene.stop();
    this.scene.wake('PlanningScene');
  }

  private render(snap = false): void {
    for (const obj of this.layer) obj.destroy();
    this.layer = [];

    const w = world();
    const arena = getArena(this.sandbox.arena);
    w.setArena(arena);
    this.arenaButton.setText(`Arena: ${arena.name} ${arena.year ? difficultyStars(arena) : ''}`.trim());
    w.setBenchVisible(false);
    w.setView('arena');
    w.timeScale = 1;
    const figures = (['player', 'enemy'] as const).flatMap((side) =>
      this.sandbox[side]
        .filter((u) => 'row' in u.position)
        .map((u) => ({
          id: `${side}:${u.instanceId}`,
          defId: u.defId,
          rank: u.rank,
          enemy: side === 'enemy',
          spot: toArena(side, u.position as { row: number; col: number }),
        })),
    );
    w.showFigures(figures, snap);

    // Paleta: marca el elegido.
    const i = PALETTE_IDS.indexOf(this.selected);
    const px = PALETTE_X + (i % 2) * (PALETTE_W + 6);
    const py = PALETTE_Y + Math.floor(i / 2) * (PALETTE_H + 4);
    this.layer.push(this.add.rectangle(px - 2, py - 2, PALETTE_W + 4, PALETTE_H + 4).setOrigin(0, 0).setStrokeStyle(3, 0xffe28a));
    this.rankButtons.forEach((b, r) => b.setSelected(r + 1 === this.rank));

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
