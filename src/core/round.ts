import type {
  Feat,
  GameState,
  PlayerState,
  Random,
  RoundResult,
  RoundSideReport,
  UnitInstance,
} from './types';
import {
  BANDIT_ROUNDS,
  EVEN_HP_MARGIN,
  FREE_XP,
  ISABEL_BONUS,
  ISABEL_WINS_NEEDED,
  PLACEMENT_MULTIPLIER,
  RETREATS_TO_OBLIVION,
  RETREAT_WARNING,
  RETREAT_WINDOW,
  REVENGE_REROLLS_PER_POINT,
  REVENGE_XP_PER_POINT,
  ROUND_INCOME,
  SWIFT_VICTORY_TIME,
  WIN_BONUS,
  baseDamage,
  gloryToLoyalty,
} from './data/rules';
import { banditWave } from './data/bandits';
import { getUnit } from './data/units';
import { allUnits } from './board';
import { addXp, rollShop } from './shop';
import { withSide } from './game';
import { countTraits, activeTier } from './synergies';
import { copiesForRank } from './pool';
import { combatResult, createCombat, simulateCombat, type Combat, type CombatResult, type SideSummary } from './combat';
import { planRival } from './ai';
import { arenaFor, arenaIdFor, fitBoardToArena } from './arena';

// Fase 5: rondas, economía, hazañas, Retirada y Olvido.
// Flujo de una ronda desde la UI:
//   1. Planificación: el jugador usa la tienda, cobra Gloria o elige la Retirada.
//   2. prepareCombat(): la IA arma su tablero y se crea el combate (bandidos o rival).
//   3. La UI corre stepCombat() hasta el final, o el jugador se retira en los primeros 10 s.
//   4. finishRound() / retreatRound(): daño, hazañas, ingreso y nueva tienda.

export type Opponent = 'bandidos' | 'rival';

export function isBanditRound(round: number): boolean {
  return round <= BANDIT_ROUNDS;
}

export function opponentOf(state: GameState): Opponent {
  return isBanditRound(state.round) ? 'bandidos' : 'rival';
}

// ── Gloria ─────────────────────────────────────────────────────────

export function canCollectGlory(state: GameState): string | null {
  if (state.winner) return 'La partida terminó';
  if (state.player.glory <= 0) return 'No tenés Gloria para cobrar';
  return null;
}

/** Cobrar Gloria: la convierte en Lealtad (Gloria + 1 por cada 3) y la deja en 0. */
export function collectGlory(state: GameState): GameState {
  const reason = canCollectGlory(state);
  if (reason) throw new Error(reason);
  const p = state.player;
  return { ...state, player: { ...p, loyalty: p.loyalty + gloryToLoyalty(p.glory), glory: 0 } };
}

// ── Retirada y Olvido ──────────────────────────────────────────────

/** Motivo por el que no se puede elegir la Retirada, o null. `combatTime` si ya empezó el combate. */
export function canRetreat(state: GameState, combatTime = 0): string | null {
  if (state.winner) return 'La partida terminó';
  if (isBanditRound(state.round)) return 'Contra los bandidos no hay Retirada';
  if (combatTime > RETREAT_WINDOW) return `La Retirada se elige en los primeros ${RETREAT_WINDOW} s del combate`;
  return null;
}

/** Aviso "Al borde del Olvido": con 3 Retiradas seguidas, la próxima es Olvido. */
export function onBrinkOfOblivion(player: PlayerState): boolean {
  return player.retreatStreak >= RETREAT_WARNING;
}

/** Olvido: el jugador abandona la partida y queda último. */
export function giveUp(state: GameState): GameState {
  if (state.winner) return state;
  return { ...state, winner: 'rival' };
}

// ── Combate ────────────────────────────────────────────────────────

/** Tablero contra el que pelea el jugador esta ronda. */
export function opponentBoard(state: GameState): UnitInstance[] {
  return isBanditRound(state.round) ? banditWave(state.round) : state.rival.board;
}

/** La IA termina su planificación y se arma el combate del jugador. */
export function prepareCombat(state: GameState, random: Random): { state: GameState; combat: Combat } {
  if (state.winner) throw new Error('La partida terminó');
  const planned = planRival(state, random);
  return { state: planned, combat: createCombat(planned.player.board, opponentBoard(planned), arenaIdFor(planned)) };
}

interface SideContext {
  result: RoundResult;
  own: SideSummary | null;
  foe: SideSummary | null;
  /** Unidades rivales que cuentan para el daño (vivas al final, o todas si hubo Retirada). */
  foeAlive: readonly { rank: number }[];
  time: number;
  vsBandits: boolean;
  opponentEternity: number;
}

function flip(result: CombatResult): CombatResult {
  return { ...result, player: result.enemy, enemy: result.player, winner: result.winner === 'draw' ? 'draw' : result.winner === 'player' ? 'enemy' : 'player' };
}

function resultFor(winner: CombatResult['winner']): RoundResult {
  return winner === 'player' ? 'win' : winner === 'enemy' ? 'loss' : 'draw';
}

function fromCombat(result: CombatResult, vsBandits: boolean, opponentEternity: number): SideContext {
  return {
    result: resultFor(result.winner),
    own: result.player,
    foe: result.enemy,
    foeAlive: result.enemy.survivors,
    time: result.time,
    vsBandits,
    opponentEternity,
  };
}

/** El rival de IA pelea contra sus propios bandidos en las rondas 1 a 3. */
function rivalBanditContext(state: GameState, random: Random): SideContext {
  const combat = simulateCombat(createCombat(state.rival.board, banditWave(state.round)), random);
  return fromCombat(combatResult(combat), true, 0);
}

/** Cierra la ronda después de un combate peleado hasta el final. */
export function finishRound(state: GameState, result: CombatResult, random: Random): GameState {
  const vsBandits = isBanditRound(state.round);
  const player = fromCombat(result, vsBandits, state.rival.eternity);
  const rival = vsBandits
    ? rivalBanditContext(state, random)
    : fromCombat(flip(result), false, state.player.eternity);
  return applyRound(state, player, rival, result.time, random);
}

/** Cierra la ronda con la Retirada del jugador (en la planificación o en los primeros 10 s). */
export function retreatRound(state: GameState, random: Random, combatTime = 0): GameState {
  const reason = canRetreat(state, combatTime);
  if (reason) throw new Error(reason);
  const rivalUnits = state.rival.board;
  const player: SideContext = {
    result: 'retreat',
    own: null,
    foe: null,
    foeAlive: rivalUnits,
    time: combatTime,
    vsBandits: false,
    opponentEternity: state.rival.eternity,
  };
  const rival: SideContext = { ...player, result: 'win', foeAlive: [], opponentEternity: state.player.eternity };
  return applyRound(state, player, rival, combatTime, random);
}

/** Planifica la IA y se retira antes de pelear. */
export function retreatBeforeCombat(state: GameState, random: Random): GameState {
  const reason = canRetreat(state);
  if (reason) throw new Error(reason);
  return retreatRound(planRival(state, random), random);
}

// ── Cierre de ronda ────────────────────────────────────────────────

function damageFor(ctx: SideContext, round: number): number {
  if (ctx.result === 'win') return 0;
  const damage = baseDamage(round) + ctx.foeAlive.reduce((sum, u) => sum + u.rank, 0);
  return ctx.result === 'retreat' ? Math.ceil(damage / 2) : damage;
}

/** Multiplicadores [Gloria, Resiliencia] según la vida de cada uno (MVP 1 contra 1). */
export function placementMultiplier(ownHp: number, foeHp: number): readonly [number, number] {
  if (Math.abs(ownHp - foeHp) <= EVEN_HP_MARGIN) return PLACEMENT_MULTIPLIER.even;
  return ownHp > foeHp ? PLACEMENT_MULTIPLIER.ahead : PLACEMENT_MULTIPLIER.behind;
}

const feat = (id: string, name: string, points: number): Feat => ({ id, name, points });

/** Hazañas de Gloria de la ronda (solo contra el rival y peleando). `streak` = racha ya actualizada. */
export function gloryFeats(ctx: SideContext, winStreak: number): Feat[] {
  if (ctx.vsBandits || ctx.result !== 'win' || !ctx.own) return [];
  const feats: Feat[] = [];
  if (ctx.own.fallen === 0) feats.push(feat('impecable', 'Victoria impecable', 2));
  if (ctx.time < SWIFT_VICTORY_TIME) feats.push(feat('fulminante', 'Victoria fulminante', 1));
  if (winStreak >= 3) feats.push(feat('racha-triunfal', 'Racha triunfal', 1));
  return feats;
}

/** Hazañas de Resiliencia de la ronda. */
export function resilienceFeats(ctx: SideContext, ownEternity: number, lossStreak: number): Feat[] {
  if (ctx.vsBandits || !ctx.own || !ctx.foe || ctx.result === 'retreat') return [];
  const feats: Feat[] = [];
  if (ctx.result === 'win') {
    const gap = ctx.opponentEternity - ownEternity;
    if (gap > 0) feats.push(feat('david-goliat', 'David contra Goliat', gap));
    if (ctx.own.started < ctx.foe.started) feats.push(feat('inferioridad', 'Inferioridad numérica', 1));
    if (ctx.own.survivors.length === 1) feats.push(feat('ultimo-en-pie', 'Último en pie', 1));
  } else {
    if (ctx.foe.survivors.length <= 2) feats.push(feat('caer-peleando', 'Caer peleando', 1));
    if (lossStreak >= 2) feats.push(feat('racha-derrotas', 'Racha de derrotas', 1));
  }
  return feats;
}

const total = (feats: readonly Feat[]) => feats.reduce((sum, f) => sum + f.points, 0);

function applySide(
  p: PlayerState,
  ctx: SideContext,
  damage: number,
  multiplier: readonly [number, number],
): { player: PlayerState; report: RoundSideReport } {
  const won = ctx.result === 'win';
  const fought = ctx.result !== 'retreat';
  const vsRival = !ctx.vsBandits;
  let player: PlayerState = { ...p, hp: Math.max(0, p.hp - damage) };

  // Rachas: la Retirada corta las dos; el empate cuenta como derrota.
  player.winStreak = won ? p.winStreak + 1 : 0;
  player.lossStreak = won || !fought ? 0 : p.lossStreak + 1;
  player.retreatStreak = fought ? 0 : p.retreatStreak + 1;
  const oblivion = player.retreatStreak >= RETREATS_TO_OBLIVION;

  const gFeats = gloryFeats(ctx, player.winStreak);
  const rFeats = resilienceFeats(ctx, p.eternity, player.lossStreak);
  const gloryGained = Math.floor(total(gFeats) * multiplier[0]);
  const resilienceGained = Math.floor(total(rFeats) * multiplier[1]);

  let gloryLost = 0;
  if (!fought) gloryLost = p.glory;
  else if (!won && vsRival) gloryLost = p.glory - Math.floor(p.glory / 2);
  player.glory = p.glory - gloryLost + gloryGained;
  player.resilience = fought ? p.resilience + resilienceGained : Math.floor(p.resilience / 2);

  // Revancha: la Resiliencia se cobra sola en la victoria.
  let revenge: RoundSideReport['revenge'] = null;
  if (won && player.resilience > 0) {
    revenge = {
      xp: player.resilience * REVENGE_XP_PER_POINT,
      rerolls: player.resilience * REVENGE_REROLLS_PER_POINT,
    };
    player = addXp({ ...player, resilience: 0, freeRerolls: player.freeRerolls + revenge.rerolls }, revenge.xp);
  }

  const honor = vsRival && fought && !won;
  if (honor) player.freeRerolls += 1;

  // Patrona del Nuevo Mundo (Isabel la Católica)
  let isabelBonus = 0;
  if (won && player.board.some((u) => u.defId === 'isabel')) {
    player.isabelWins += 1;
    if (player.isabelWins % ISABEL_WINS_NEEDED === 0) isabelBonus = ISABEL_BONUS;
  }

  const income = ROUND_INCOME + (won ? WIN_BONUS : 0);
  player = addXp({ ...player, loyalty: player.loyalty + income + isabelBonus }, FREE_XP);

  return {
    player,
    report: {
      result: ctx.result,
      damageTaken: damage,
      gloryFeats: gFeats,
      resilienceFeats: rFeats,
      gloryGained,
      resilienceGained,
      gloryLost,
      revenge,
      honor,
      isabelBonus,
      income,
      oblivion,
    },
  };
}

function applyRound(
  state: GameState,
  playerCtx: SideContext,
  rivalCtx: SideContext,
  time: number,
  random: Random,
): GameState {
  const vsBandits = isBanditRound(state.round);
  const playerDamage = damageFor(playerCtx, state.round);
  const rivalDamage = damageFor(rivalCtx, state.round);
  const playerHp = state.player.hp - playerDamage;
  const rivalHp = state.rival.hp - rivalDamage;
  const p = applySide(state.player, playerCtx, playerDamage, placementMultiplier(playerHp, rivalHp));
  const r = applySide(state.rival, rivalCtx, rivalDamage, placementMultiplier(rivalHp, playerHp));
  let player = p.player;
  let rival = r.player;

  // Informes de Genio militar: cada uno guarda lo que vio del otro (solo contra el rival).
  if (!vsBandits) {
    player = { ...player, lastSeenEnemyBoard: clone(state.rival.board), lastSeenEnemyRoster: clone(allUnits(state.rival)) };
    rival = { ...rival, lastSeenEnemyBoard: clone(state.player.board), lastSeenEnemyRoster: clone(allUnits(state.player)) };
  }

  let next: GameState = {
    ...state,
    round: state.round + 1,
    player,
    rival,
    lastRound: { round: state.round, arena: arenaIdFor(state), vsBandits, time, player: p.report, rival: r.report },
  };
  // La arena de la ronda nueva puede tener agua u obstáculos donde había unidades.
  const nextArena = arenaFor(next);
  next = { ...next, player: fitBoardToArena(next.player, nextArena, 'player'), rival: fitBoardToArena(next.rival, nextArena, 'rival') };
  next = { ...next, winner: winnerOf(next, p.report.oblivion) };
  if (next.winner) return next;
  next = rollShop(next, random);
  return withSide(next, 'rival', (s) => rollShop(s, random));
}

function winnerOf(state: GameState, playerOblivion: boolean): GameState['winner'] {
  if (playerOblivion) return 'rival';
  const { player, rival } = state;
  if (player.hp > 0 && rival.hp > 0) return null;
  return player.hp >= rival.hp ? 'player' : 'rival';
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ── Informes de Genio militar ──────────────────────────────────────

export interface IntelChange {
  defId: string;
  name: string;
}

export interface BattleReport {
  /** 1 = Informe de batalla, 2 = Inteligencia. */
  level: number;
  /** El rival tiene Contraespionaje: no hay informe. */
  blocked: boolean;
  /** Formación del rival en el último combate contra vos. */
  board: UnitInstance[];
  /** Solo con Inteligencia: cambios desde ese combate. */
  bought: IntelChange[];
  sold: IntelChange[];
  upgraded: IntelChange[];
}

/** Nivel de Genio militar del tablero de un jugador (0 si no lo tiene activo). */
export function genioLevel(player: PlayerState): number {
  const counts = countTraits(player.board.map((u) => getUnit(u.defId)));
  return activeTier('genio', counts.genio)?.value ?? 0;
}

/** Informe de batalla para `viewer`, o null si no tiene Genio militar o nunca enfrentó al rival. */
export function battleReport(state: GameState, viewer: 'player' | 'rival' = 'player'): BattleReport | null {
  const me = viewer === 'player' ? state.player : state.rival;
  const them = viewer === 'player' ? state.rival : state.player;
  const level = genioLevel(me);
  if (level === 0 || !me.lastSeenEnemyBoard) return null;
  const empty = { bought: [], sold: [], upgraded: [] };
  if (genioLevel(them) >= 3) return { level, blocked: true, board: [], ...empty };
  const report: BattleReport = { level, blocked: false, board: me.lastSeenEnemyBoard, ...empty };
  if (level < 2 || !me.lastSeenEnemyRoster) return report;

  const summary = (units: readonly UnitInstance[]) => {
    const map = new Map<string, { copies: number; best: number }>();
    for (const u of units) {
      const entry = map.get(u.defId) ?? { copies: 0, best: 0 };
      entry.copies += copiesForRank(u.rank);
      entry.best = Math.max(entry.best, u.rank);
      map.set(u.defId, entry);
    }
    return map;
  };
  const before = summary(me.lastSeenEnemyRoster);
  const now = summary(allUnits(them));
  const ids = new Set([...before.keys(), ...now.keys()]);
  for (const defId of [...ids].sort()) {
    const b = before.get(defId) ?? { copies: 0, best: 0 };
    const n = now.get(defId) ?? { copies: 0, best: 0 };
    const change = { defId, name: getUnit(defId).name };
    if (n.copies > b.copies) report.bought.push(change);
    if (n.copies < b.copies) report.sold.push(change);
    if (n.best > b.best && b.best > 0) report.upgraded.push(change);
  }
  return report;
}
