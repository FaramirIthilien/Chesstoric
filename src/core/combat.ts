import type { Era, Origin, Random, Rank, Role, Stats, UnitInstance } from './types';
import { RANK_MULTIPLIER, findUnitDef } from './data/units';
import { findBandit } from './data/bandits';
import { TECH_BY_ERA, type TraitId } from './data/traits';
import { ABILITY_VALUES as AV, NEAR_RADIUS, PASSIVE_VALUES as PV } from './data/abilities';
import { BOARD_COLS, BOARD_ROWS } from './data/rules';
import { DEFAULT_ARENA, RULE_VALUES as RV, getArena, terrainAt, type ArenaDefinition, type TerrainInfo } from './data/arenas';
import { activeTier } from './synergies';

// Motor de combate (Fase 4). TypeScript puro y determinista: el azar (esquiva y crítico) entra
// como parámetro. El combate es data plana; stepCombat() avanza el reloj y devuelve los eventos
// del paso para que la UI los anime. simulateCombat() lo corre entero (tests, IA, rondas del rival).
//
// Arena: 8 filas × 7 columnas. El rival ocupa las filas 0 a 3 y el jugador las 4 a 7.
// Cada lado ubica sus unidades con la fila 0 adelante, así que el tablero rival se gira 180°.

export type Side = 'player' | 'enemy';

export const ARENA_ROWS = BOARD_ROWS * 2;
export const ARENA_COLS = BOARD_COLS;
/** Duración máxima del combate en segundos. Si se llega, es empate. */
export const MAX_COMBAT_TIME = 30;
/** Paso de la simulación en segundos. */
export const COMBAT_DT = 0.05;
/** Segundos que tarda una unidad en moverse una casilla. */
export const MOVE_TIME = 0.4;
/** Retraso antes del primer ataque. */
const FIRST_ATTACK_DELAY = 0.35;
const DETERMINATION_ON_ATTACK = 10;
const DETERMINATION_ON_HIT = 5;
const CRIT_MULTIPLIER = 1.5;
/**
 * Ritmo del combate: multiplica todo el daño (ataques y habilidades). Con los stats del elenco
 * y la fórmula del diseño, sin esto 1 de cada 4 combates llegaba a los 30 s.
 */
export const COMBAT_PACE = 1.6;

export interface Cell {
  row: number;
  col: number;
}

export type EffectKind =
  | 'armor' // + armadura
  | 'damage' // + % de daño hecho
  | 'speed' // + % de velocidad de ataque
  | 'weaken' // − % de daño hecho (Armonía)
  | 'double' // ataca dos veces (Dos espadas)
  | 'silence' // no lanza habilidades
  | 'banish' // desterrado (Descartes)
  | 'convert' // cuenta como Occidental (Isabel)
  | 'marked' // recibe + % de daño del equipo rival (Media luna)
  | 'taunt'; // obligado a atacar a sourceId (Corazón valiente)

export interface Effect {
  kind: EffectKind;
  value: number;
  until: number;
  sourceId: string;
}

export interface Shield {
  amount: number;
  until: number;
}

export interface Fighter {
  id: string;
  defId: string;
  name: string;
  side: Side;
  rank: Rank;
  era: Era | null;
  roles: readonly Role[];
  origin: Origin | null;
  abilityId: string | null;
  /** Jinete de la Horda: no cuenta para sinergias ni para el daño al jugador. */
  summon: boolean;
  expiresAt: number | null;
  /** Stats base ya escalados por rango. */
  stats: Stats;
  maxHp: number;
  hp: number;
  resolve: number;
  cell: Cell;
  /** Casilla inicial: vuelve acá al terminar un destierro. */
  home: Cell;
  attackTimer: number;
  moveTimer: number;
  targetId: string | null;
  effects: Effect[];
  shields: Shield[];
  alive: boolean;
  // Pasivas
  /** Gengis Kan: enemigos caídos (cada uno da velocidad de ataque). */
  speedStacks: number;
  /** Wallace bajó del 50%. */
  enraged: boolean;
  /** Guan Yu ya usó su Juramento. */
  oathUsed: boolean;
  /** Descartes ya anuló una habilidad. */
  doubtUsed: boolean;
  /** Aliados caídos en este combate (Boudica). */
  allyDeaths: number;
}

export type CombatEvent =
  | { kind: 'attack'; source: string; target: string }
  | { kind: 'damage'; source: string; target: string; amount: number; crit: boolean; ability: boolean }
  | { kind: 'dodge'; source: string; target: string }
  | { kind: 'cast'; source: string; name: string }
  | { kind: 'heal'; target: string; amount: number }
  | { kind: 'shield'; target: string; amount: number }
  | { kind: 'death'; target: string; killer: string | null }
  | { kind: 'banish'; source: string; target: string }
  | { kind: 'return'; target: string }
  | { kind: 'convert'; source: string; target: string }
  | { kind: 'silence'; source: string; target: string }
  | { kind: 'nullified'; source: string; target: string }
  | { kind: 'summon'; source: string; target: string }
  | { kind: 'expire'; target: string }
  | { kind: 'passive'; source: string; name: string };

export type TraitCounts = Partial<Record<TraitId, number>>;

export interface Combat {
  time: number;
  /** Arena (id): terreno por casilla y regla de la batalla. */
  arenaId: string;
  fighters: Fighter[];
  /** Eventos del último paso. */
  events: CombatEvent[];
  over: boolean;
  winner: Side | 'draw' | null;
  /** Rasgos activos de cada lado, recalculados en cada paso (destierro y conversión los cambian). */
  traits: Record<Side, TraitCounts>;
  nextSummon: number;
}

/** Lo mínimo que necesita el combate de una unidad: personaje, rango y casilla de su lado. */
export type ArmyUnit = Pick<UnitInstance, 'instanceId' | 'defId' | 'rank' | 'position'>;

interface Template {
  name: string;
  stats: Stats;
  era: Era | null;
  roles: readonly Role[];
  origin: Origin | null;
  abilityId: string | null;
}

function template(defId: string): Template {
  const unit = findUnitDef(defId);
  if (unit) {
    return {
      name: unit.name,
      stats: unit.baseStats,
      era: unit.era,
      roles: unit.roles,
      origin: unit.origin,
      abilityId: unit.ability.id,
    };
  }
  const bandit = findBandit(defId);
  if (bandit) {
    return { name: bandit.name, stats: bandit.baseStats, era: null, roles: [], origin: null, abilityId: null };
  }
  throw new Error(`Personaje desconocido: ${defId}`);
}

/** Casilla de la arena para una posición del tablero de un lado. */
export function toArena(side: Side, pos: Cell): Cell {
  if (side === 'player') return { row: BOARD_ROWS + pos.row, col: pos.col };
  return { row: BOARD_ROWS - 1 - pos.row, col: BOARD_COLS - 1 - pos.col };
}

function makeFighter(unit: ArmyUnit, side: Side): Fighter {
  if ('bench' in unit.position) throw new Error('Solo pelean las unidades del tablero');
  const t = template(unit.defId);
  const mult = RANK_MULTIPLIER[unit.rank];
  const stats: Stats = {
    ...t.stats,
    maxHp: Math.round(t.stats.maxHp * mult),
    attack: Math.round(t.stats.attack * mult),
  };
  const cell = toArena(side, unit.position);
  const lateral = unit.position.col === 0 || unit.position.col === BOARD_COLS - 1;
  return {
    id: `${side === 'player' ? 'p' : 'e'}:${unit.instanceId}`,
    defId: unit.defId,
    name: t.name,
    side,
    rank: unit.rank,
    era: t.era,
    roles: t.roles,
    origin: t.origin,
    abilityId: t.abilityId,
    summon: false,
    expiresAt: null,
    stats,
    maxHp: stats.maxHp,
    hp: stats.maxHp,
    resolve: stats.startResolve + (unit.defId === 'anibal' && lateral ? PV.cruceAlpes : 0),
    cell,
    home: { ...cell },
    attackTimer: FIRST_ATTACK_DELAY,
    moveTimer: 0,
    targetId: null,
    effects: [],
    shields: [],
    alive: true,
    speedStacks: 0,
    enraged: false,
    oathUsed: false,
    doubtUsed: false,
    allyDeaths: 0,
  };
}

/**
 * Arma el combate en una arena. Antigüedad suma vida al empezar (se cuenta con el tablero inicial).
 * Quien quedó parado en agua u obstáculos (o dos en la misma casilla) se corre a la libre más cercana.
 */
export function createCombat(
  playerBoard: readonly ArmyUnit[],
  enemyBoard: readonly ArmyUnit[],
  arenaId: string = DEFAULT_ARENA,
): Combat {
  const fighters = [
    ...playerBoard.map((u) => makeFighter(u, 'player')),
    ...enemyBoard.map((u) => makeFighter(u, 'enemy')),
  ];
  const combat: Combat = {
    time: 0,
    arenaId,
    fighters,
    events: [],
    over: false,
    winner: null,
    traits: { player: {}, enemy: {} },
    nextSummon: 1,
  };
  const placed: Fighter[] = [];
  for (const f of fighters) {
    const clash = placed.some((o) => o.cell.row === f.cell.row && o.cell.col === f.cell.col);
    if (clash || !terrainOf(combat, f.cell).walkable) {
      f.cell = nearestFree(combat, f.cell, f, placed) ?? f.cell;
      f.home = { ...f.cell };
    }
    placed.push(f);
  }
  updateTraits(combat);
  for (const f of fighters) {
    const bonus = tier(combat, f.side, 'antiguedad');
    f.maxHp += bonus;
    f.hp += bonus;
    // Emboscada (Teutoburgo): quien empieza en el bosque arranca con Determinación.
    if (arena(combat).rule === 'emboscada' && terrainOf(combat, f.cell).id === 'bosque') {
      f.resolve = Math.min(f.stats.maxResolve, f.resolve + RV.emboscada);
    }
  }
  checkEnd(combat);
  return combat;
}

// ── Consultas ──────────────────────────────────────────────────────

export function arena(c: Combat): ArenaDefinition {
  return getArena(c.arenaId ?? DEFAULT_ARENA);
}

export function terrainOf(c: Combat, cell: Cell): TerrainInfo {
  return terrainAt(arena(c), cell.row, cell.col);
}

/** Alcance efectivo: colina (+1 a distancia) y niebla de Austerlitz (−1 los primeros segundos). */
export function rangeOf(c: Combat, f: Fighter): number {
  let range = f.stats.range;
  if (range >= 2) range += terrainOf(c, f.cell).rangeBonus;
  if (arena(c).rule === 'niebla' && c.time < RV.niebla) range -= 1;
  return Math.max(1, range);
}

export function distance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

function has(f: Fighter, kind: EffectKind, time: number): boolean {
  return f.effects.some((e) => e.kind === kind && e.until > time);
}

function sumEffect(f: Fighter, kind: EffectKind, time: number): number {
  return f.effects.reduce((sum, e) => (e.kind === kind && e.until > time ? sum + e.value : sum), 0);
}

export function isBanished(f: Fighter, time: number): boolean {
  return has(f, 'banish', time);
}

/** Vivo y en el tablero (no desterrado). */
function active(f: Fighter, time: number): boolean {
  return f.alive && !isBanished(f, time);
}

function enemiesOf(c: Combat, f: Fighter): Fighter[] {
  return c.fighters.filter((o) => o.side !== f.side && active(o, c.time));
}

function alliesOf(c: Combat, f: Fighter): Fighter[] {
  return c.fighters.filter((o) => o.side === f.side && active(o, c.time));
}

function byId(c: Combat, id: string | null): Fighter | null {
  return id === null ? null : (c.fighters.find((f) => f.id === id) ?? null);
}

/** Origen para las sinergias: un Oriental convertido cuenta como Occidental. */
function countsAs(f: Fighter, origin: 'oriental' | 'occidental', time: number): boolean {
  if (f.origin === 'mitico') return true;
  const converted = has(f, 'convert', time);
  if (origin === 'occidental') return f.origin === 'occidental' || converted;
  return f.origin === 'oriental' && !converted;
}

/** Recalcula los rasgos de cada lado: personajes distintos, sin invocaciones ni desterrados. */
function updateTraits(c: Combat): void {
  for (const side of ['player', 'enemy'] as const) {
    const counts: TraitCounts = {};
    const add = (id: TraitId) => (counts[id] = (counts[id] ?? 0) + 1);
    const seen = new Set<string>();
    for (const f of c.fighters) {
      if (f.side !== side || f.summon || isBanished(f, c.time) || seen.has(f.defId)) continue;
      seen.add(f.defId);
      if (f.era) add(f.era);
      for (const role of f.roles) add(role);
      if (countsAs(f, 'oriental', c.time)) add('oriental');
      if (countsAs(f, 'occidental', c.time)) add('occidental');
    }
    c.traits[side] = counts;
  }
}

function tier(c: Combat, side: Side, id: TraitId): number {
  return activeTier(id, c.traits[side][id] ?? 0)?.value ?? 0;
}

/** Bonus de un rasgo de miembros, solo si la unidad tiene ese rasgo. */
function memberTier(c: Combat, f: Fighter, id: TraitId): number {
  if (f.summon) return 0;
  let member: boolean;
  if (id === 'oriental' || id === 'occidental') member = countsAs(f, id, c.time);
  else member = f.roles.includes(id as Role) || f.era === id;
  return member ? tier(c, f.side, id) : 0;
}

function allyAlive(c: Combat, f: Fighter, defId: string): boolean {
  return alliesOf(c, f).some((a) => a.defId === defId);
}

export function attackOf(c: Combat, f: Fighter): number {
  return f.stats.attack + memberTier(c, f, 'guerrero');
}

export function armorOf(c: Combat, f: Fighter): number {
  const cesarInRow = alliesOf(c, f).some(
    (a) => a.defId === 'cesar' && a.cell.row === f.cell.row && a.id !== f.id,
  );
  return (
    f.stats.armor +
    memberTier(c, f, 'heroe') +
    (cesarInRow ? PV.disciplina : 0) +
    sumEffect(f, 'armor', c.time)
  );
}

export function attackSpeedOf(c: Combat, f: Fighter): number {
  const bonus =
    (f.summon ? 0 : tier(c, f.side, 'medieval')) +
    sumEffect(f, 'speed', c.time) +
    PV.granKan * f.speedStacks +
    (f.enraged ? PV.libertad.speed : 0);
  let mult = 1 + bonus / 100;
  const rule = arena(c).rule;
  if (rule === 'invierno') mult *= RV.invierno;
  if (rule === 'carga-final' && c.time >= RV.cargaFinal.from) mult *= RV.cargaFinal.speed;
  if (rule === 'lluvia' && f.stats.range >= 2) mult *= RV.lluvia;
  return f.stats.attackSpeed * mult;
}

export function techOf(c: Combat, f: Fighter): number {
  if (f.summon || !f.era) return 0;
  return TECH_BY_ERA[f.era] + tier(c, f.side, 'moderna');
}

export function resolvePerSecond(c: Combat, f: Fighter): number {
  const sabio = memberTier(c, f, 'sabio');
  const allies = alliesOf(c, f);
  const confucio = allies.some((a) => a.defId === 'confucio' && a.id !== f.id && distance(a.cell, f.cell) === 1);
  const soliman = f.roles.includes('sabio') && allies.some((a) => a.defId === 'soliman');
  // Maestro y Mecenas no se suman sobre el mismo aliado: recibe solo la mayor (las dos dan 2).
  return sabio + (confucio || soliman ? PV.maestro : 0);
}

/** Escala un valor de habilidad por rango y Tecnología. */
function power(c: Combat, f: Fighter, base: number): number {
  return Math.round(base * RANK_MULTIPLIER[f.rank] * (1 + techOf(c, f) / 100));
}

function aliveCount(c: Combat, side: Side): number {
  return c.fighters.filter((f) => f.side === side && f.alive).length;
}

// ── Daño, curación y muertes ───────────────────────────────────────

function emit(c: Combat, event: CombatEvent): void {
  c.events.push(event);
}

/** Una habilidad enemiga va a afectar a `target`. Devuelve false si la Duda metódica la anula. */
function affect(c: Combat, caster: Fighter, target: Fighter): boolean {
  if (target.defId === 'descartes' && !target.doubtUsed) {
    target.doubtUsed = true;
    emit(c, { kind: 'nullified', source: caster.id, target: target.id });
    return false;
  }
  return true;
}

function damageMultiplier(c: Combat, source: Fighter, target: Fighter): number {
  let bonus = sumEffect(source, 'damage', c.time);
  if (source.defId === 'boudica') bonus += Math.min(PV.venganza.max, PV.venganza.perDeath * source.allyDeaths);
  bonus += target.effects
    .filter((e) => e.kind === 'marked' && e.until > c.time)
    .reduce((sum, e) => {
      const marker = byId(c, e.sourceId);
      return marker && marker.side === source.side ? sum + e.value : sum;
    }, 0);
  let mult = 1 + bonus;
  mult *= 1 - Math.min(0.9, sumEffect(source, 'weaken', c.time));
  const yi =
    allyAlive(c, target, 'yi') && aliveCount(c, target.side) < aliveCount(c, source.side);
  if (yi) mult *= 1 - PV.myeongnyang;
  // Terreno y regla de la arena
  const at = terrainOf(c, source.cell);
  const df = terrainOf(c, target.cell);
  mult *= at.damageDealt * df.damageTaken;
  const rule = arena(c).rule;
  if (rule === 'flancos' && (source.cell.col <= 1 || source.cell.col >= BOARD_COLS - 2)) mult *= RV.flancos;
  if (rule === 'abordaje' && source.stats.range <= 1) mult *= RV.abordaje;
  if (rule === 'falange' && df.id === 'barro') mult *= RV.falange;
  return mult;
}

function dealDamage(
  c: Combat,
  source: Fighter,
  target: Fighter,
  raw: number,
  options: { ability: boolean; crit?: boolean },
): void {
  if (!active(target, c.time)) return;
  const armor = Math.max(0, armorOf(c, target));
  let amount = Math.round((raw * COMBAT_PACE * damageMultiplier(c, source, target) * 100) / (100 + armor));
  if (amount <= 0) return;
  emit(c, { kind: 'damage', source: source.id, target: target.id, amount, crit: options.crit ?? false, ability: options.ability });
  for (const shield of target.shields) {
    if (shield.until <= c.time) continue;
    const absorbed = Math.min(shield.amount, amount);
    shield.amount -= absorbed;
    amount -= absorbed;
  }
  target.shields = target.shields.filter((s) => s.amount > 0 && s.until > c.time);
  target.hp -= amount;
  target.resolve = Math.min(target.stats.maxResolve, target.resolve + DETERMINATION_ON_HIT);
  if (target.hp <= 0) {
    kill(c, target, source);
    return;
  }
  // Libertad (Wallace)
  if (target.defId === 'wallace' && !target.enraged && target.hp < target.maxHp * PV.libertad.threshold) {
    target.enraged = true;
    emit(c, { kind: 'passive', source: target.id, name: 'Libertad' });
  }
  // Juramento del Jardín de Melocotones (Guan Yu adyacente)
  if (target.hp < target.maxHp * PV.juramento.threshold) {
    for (const guan of alliesOf(c, target)) {
      if (guan.defId !== 'guan-yu' || guan.oathUsed || guan.id === target.id) continue;
      if (distance(guan.cell, target.cell) !== 1) continue;
      guan.oathUsed = true;
      addEffect(guan, 'damage', PV.juramento.bonus, c.time + PV.juramento.duration, guan.id);
      emit(c, { kind: 'passive', source: guan.id, name: 'Juramento del Jardín de Melocotones' });
    }
  }
}

function heal(c: Combat, target: Fighter, amount: number): void {
  if (!target.alive || amount <= 0) return;
  const healed = Math.min(Math.round(amount), target.maxHp - target.hp);
  if (healed <= 0) return;
  target.hp += healed;
  emit(c, { kind: 'heal', target: target.id, amount: healed });
}

function shield(c: Combat, target: Fighter, amount: number, until: number): void {
  target.shields.push({ amount, until });
  emit(c, { kind: 'shield', target: target.id, amount });
}

function addEffect(f: Fighter, kind: EffectKind, value: number, until: number, sourceId: string): void {
  f.effects.push({ kind, value, until, sourceId });
}

function kill(c: Combat, dead: Fighter, killer: Fighter | null): void {
  dead.alive = false;
  dead.hp = 0;
  dead.shields = [];
  emit(c, { kind: 'death', target: dead.id, killer: killer?.id ?? null });
  if (dead.summon) return;
  const allies = c.fighters.filter((f) => f.side === dead.side && f.alive);
  for (const ally of allies) ally.allyDeaths += 1;
  // Mártir (Juana de Arco)
  if (dead.defId === 'juana') {
    for (const ally of allies) ally.resolve = Math.min(ally.stats.maxResolve, ally.resolve + PV.martir);
    emit(c, { kind: 'passive', source: dead.id, name: 'Mártir' });
  }
  // Gran Kan (Gengis Kan): cada Gengis vivo del otro lado acelera a todo su equipo.
  const rivals = c.fighters.filter((f) => f.side !== dead.side && f.alive);
  const kans = rivals.filter((f) => f.defId === 'gengis').length;
  if (kans > 0) for (const f of rivals) f.speedStacks += kans;
  if (!killer || !killer.alive) return;
  // Invicto en duelos (Musashi)
  if (killer.defId === 'musashi') heal(c, killer, killer.maxHp * PV.invicto);
  // Caballerosidad (Saladino)
  if (killer.defId === 'saladino') {
    const hurt = alliesOf(c, killer).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) heal(c, hurt, hurt.maxHp * PV.caballerosidad);
  }
}

// ── Objetivos y movimiento ─────────────────────────────────────────

function nearest(from: Fighter, candidates: readonly Fighter[]): Fighter | null {
  let best: Fighter | null = null;
  let bestD = Infinity;
  for (const f of candidates) {
    const d = distance(from.cell, f.cell);
    if (d < bestD) {
      best = f;
      bestD = d;
    }
  }
  return best;
}

function acquireTarget(c: Combat, f: Fighter): Fighter | null {
  const taunt = f.effects.find((e) => e.kind === 'taunt' && e.until > c.time);
  const forced = taunt ? byId(c, taunt.sourceId) : null;
  if (forced && active(forced, c.time)) {
    f.targetId = forced.id;
    return forced;
  }
  const current = byId(c, f.targetId);
  if (current && active(current, c.time)) return current;
  const next = nearest(f, enemiesOf(c, f));
  f.targetId = next?.id ?? null;
  return next;
}

function inBounds(cell: Cell): boolean {
  return cell.row >= 0 && cell.row < ARENA_ROWS && cell.col >= 0 && cell.col < ARENA_COLS;
}

function occupied(c: Combat, cell: Cell, except?: Fighter): boolean {
  return c.fighters.some(
    (f) => f !== except && active(f, c.time) && f.cell.row === cell.row && f.cell.col === cell.col,
  );
}

/** Casilla dentro de la arena, pisable y sin nadie. */
function free(c: Combat, cell: Cell, except?: Fighter): boolean {
  return inBounds(cell) && terrainOf(c, cell).walkable && !occupied(c, cell, except);
}

const NEIGHBORS: readonly Cell[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
  { row: -1, col: -1 },
  { row: -1, col: 1 },
  { row: 1, col: -1 },
  { row: 1, col: 1 },
];

/**
 * Avanza una casilla por el camino más corto hasta quedar a tiro del objetivo, rodeando el agua,
 * los obstáculos y a las otras unidades (búsqueda en anchura sobre la grilla de 8 × 7).
 * Si no hay camino, se acerca como pueda. Devuelve la casilla nueva, o null si no se movió.
 */
function stepToward(c: Combat, f: Fighter, target: Fighter): Cell | null {
  const range = rangeOf(c, f);
  const key = (cell: Cell) => cell.row * ARENA_COLS + cell.col;
  const prev = new Map<number, number>();
  const start = key(f.cell);
  prev.set(start, -1);
  const queue: Cell[] = [f.cell];
  let goal: Cell | null = null;
  while (queue.length > 0) {
    const cell = queue.shift()!;
    if (key(cell) !== start && distance(cell, target.cell) <= range) {
      goal = cell;
      break;
    }
    for (const d of NEIGHBORS) {
      const next = { row: cell.row + d.row, col: cell.col + d.col };
      if (!free(c, next, f) || prev.has(key(next))) continue;
      prev.set(key(next), key(cell));
      queue.push(next);
    }
  }
  let step: Cell | null = null;
  if (goal) {
    let k = key(goal);
    while (prev.get(k) !== start) k = prev.get(k)!;
    step = { row: Math.floor(k / ARENA_COLS), col: k % ARENA_COLS };
  } else {
    // Sin camino: la casilla vecina libre que más lo acerque.
    const current = distance(f.cell, target.cell);
    let bestScore = Infinity;
    for (const d of NEIGHBORS) {
      const cell = { row: f.cell.row + d.row, col: f.cell.col + d.col };
      if (!free(c, cell, f)) continue;
      const dist = distance(cell, target.cell);
      if (dist >= current) continue;
      const score = dist * 100 + (cell.row - target.cell.row) ** 2 + (cell.col - target.cell.col) ** 2;
      if (score < bestScore) {
        step = cell;
        bestScore = score;
      }
    }
  }
  if (step) f.cell = step;
  return step;
}

/** Segundos para entrar a una casilla: terreno y regla de la arena. */
function moveTime(c: Combat, cell: Cell): number {
  const rule = arena(c).rule;
  const factor = rule === 'carrera' ? RV.carrera : rule === 'llanura' ? RV.llanura : 1;
  return MOVE_TIME * terrainOf(c, cell).moveFactor * factor;
}

/** La casilla libre más cercana a `cell` (ella misma si está libre). */
function nearestFree(c: Combat, cell: Cell, except?: Fighter, among?: readonly Fighter[]): Cell | null {
  const taken = (cand: Cell) =>
    among ? among.some((o) => o !== except && o.cell.row === cand.row && o.cell.col === cand.col) : occupied(c, cand, except);
  for (let radius = 0; radius < Math.max(ARENA_ROWS, ARENA_COLS); radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
        const candidate = { row: cell.row + dr, col: cell.col + dc };
        if (inBounds(candidate) && terrainOf(c, candidate).walkable && !taken(candidate)) return candidate;
      }
    }
  }
  return null;
}

// ── Habilidades ────────────────────────────────────────────────────

function cast(c: Combat, f: Fighter, target: Fighter | null, ability: string): void {
  const t = c.time;
  const near = (list: Fighter[], radius = NEAR_RADIUS) => list.filter((o) => distance(o.cell, f.cell) <= radius);
  switch (ability) {
    case 'guadana-dragon': {
      const adjacent = near(enemiesOf(c, f), 1);
      const hits = adjacent.length > 0 ? adjacent : target ? [target] : [];
      for (const e of hits) if (affect(c, f, e)) dealDamage(c, f, e, power(c, f, AV['guadana-dragon'].damage), { ability: true });
      break;
    }
    case 'media-luna': {
      if (!target || !affect(c, f, target)) break;
      addEffect(target, 'marked', AV['media-luna'].bonus, t + AV['media-luna'].duration, f.id);
      for (const ally of near(alliesOf(c, f))) ally.targetId = target.id;
      break;
    }
    case 'vasallos-corona': {
      const orientals = enemiesOf(c, f).filter((e) => e.origin === 'oriental' && !has(e, 'convert', t));
      const victim = nearest(f, orientals);
      if (victim) {
        addEffect(victim, 'convert', 1, t + AV['vasallos-corona'].duration, f.id);
        emit(c, { kind: 'convert', source: f.id, target: victim.id });
        updateTraits(c);
      } else {
        const hurt = alliesOf(c, f).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (hurt) heal(c, hurt, power(c, f, hurt.maxHp * AV['vasallos-corona'].healPct) / RANK_MULTIPLIER[f.rank]);
      }
      break;
    }
    case 'corazon-valiente': {
      addEffect(f, 'armor', AV['corazon-valiente'].armor, t + AV['corazon-valiente'].duration, f.id);
      for (const e of near(enemiesOf(c, f))) {
        if (e.defId === 'lutero' || !affect(c, f, e)) continue; // Aquí estoy: no puede ser desplazado
        addEffect(e, 'taunt', 1, t + AV['corazon-valiente'].duration, f.id);
        e.targetId = f.id;
      }
      break;
    }
    case 'estandarte': {
      for (const a of near(alliesOf(c, f))) shield(c, a, power(c, f, AV.estandarte.shield), t + AV.estandarte.duration);
      break;
    }
    case 'armonia': {
      for (const e of near(enemiesOf(c, f))) {
        if (affect(c, f, e)) addEffect(e, 'weaken', AV.armonia.reduction, t + AV.armonia.duration, f.id);
      }
      break;
    }
    case 'dos-espadas': {
      addEffect(f, 'double', 1, t + AV['dos-espadas'].duration, f.id);
      break;
    }
    case 'carga': {
      if (target && affect(c, f, target)) dealDamage(c, f, target, power(c, f, AV.carga.damage), { ability: true });
      break;
    }
    case 'barcos-tortuga': {
      const back = (a: Fighter) => (f.side === 'player' ? a.cell.row >= ARENA_ROWS - 2 : a.cell.row <= 1);
      const allies = alliesOf(c, f).filter(back);
      for (const a of allies.length > 0 ? allies : [f]) {
        shield(c, a, power(c, f, AV['barcos-tortuga'].shield), t + AV['barcos-tortuga'].duration);
      }
      break;
    }
    case '95-tesis': {
      for (const e of near(enemiesOf(c, f))) {
        if (!affect(c, f, e)) continue;
        e.shields = [];
        e.effects = e.effects.filter((x) => !['armor', 'damage', 'speed', 'double'].includes(x.kind));
        if (e.defId === 'lutero') continue; // Aquí estoy: no puede ser silenciado
        addEffect(e, 'silence', 1, t + AV['95-tesis'].silence, f.id);
        emit(c, { kind: 'silence', source: f.id, target: e.id });
      }
      break;
    }
    case 'carro-guerra': {
      const dir = f.side === 'player' ? -1 : 1;
      const ahead = (e: Fighter) => (e.cell.row - f.cell.row) * dir > 0;
      for (const e of enemiesOf(c, f).filter((e) => ahead(e) && Math.abs(e.cell.col - f.cell.col) <= 1)) {
        if (affect(c, f, e)) dealDamage(c, f, e, power(c, f, AV['carro-guerra'].damage), { ability: true });
      }
      // Atraviesa: queda en la casilla libre más lejana de su columna.
      for (let row = dir === -1 ? 0 : ARENA_ROWS - 1; row !== f.cell.row; row -= dir) {
        const cell = { row, col: f.cell.col };
        if (free(c, cell, f)) {
          f.cell = cell;
          break;
        }
      }
      break;
    }
    case 'veni-vidi-vici': {
      for (const a of alliesOf(c, f)) addEffect(a, 'damage', AV['veni-vidi-vici'].bonus, t + AV['veni-vidi-vici'].duration, f.id);
      break;
    }
    case 'legislador': {
      for (const a of alliesOf(c, f)) {
        addEffect(a, 'armor', AV.legislador.armor, t + AV.legislador.duration, f.id);
        addEffect(a, 'speed', AV.legislador.speed, t + AV.legislador.duration, f.id);
      }
      break;
    }
    case 'horda': {
      const mult = RANK_MULTIPLIER[f.rank];
      for (let i = 0; i < AV.horda.count; i++) {
        const cell = nearestFree(c, f.cell);
        if (!cell) break;
        const rider: Fighter = {
          ...makeFighter(
            { instanceId: `jinete${c.nextSummon++}`, defId: 'bandido', rank: 1, position: { row: 0, col: 0 } },
            f.side,
          ),
          defId: 'jinete',
          name: 'Jinete mongol',
          summon: true,
          expiresAt: t + AV.horda.duration,
          cell,
          home: { ...cell },
        };
        rider.stats = { ...rider.stats, maxHp: Math.round(AV.horda.hp * mult), attack: Math.round(AV.horda.attack * mult), attackSpeed: 0.8, armor: 20 };
        rider.maxHp = rider.stats.maxHp;
        rider.hp = rider.maxHp;
        c.fighters.push(rider);
        emit(c, { kind: 'summon', source: f.id, target: rider.id });
      }
      break;
    }
    case 'pienso-existo': {
      const victims = enemiesOf(c, f)
        .sort((a, b) => attackOf(c, b) - attackOf(c, a))
        .slice(0, AV['pienso-existo'].count);
      for (const e of victims) {
        if (!affect(c, f, e)) continue;
        addEffect(e, 'banish', 1, t + AV['pienso-existo'].duration, f.id);
        emit(c, { kind: 'banish', source: f.id, target: e.id });
      }
      // Quien apuntaba a un desterrado busca otro objetivo.
      for (const o of c.fighters) if (o.targetId && victims.some((v) => v.id === o.targetId)) o.targetId = null;
      updateTraits(c);
      break;
    }
    default:
      break;
  }
}

// ── Reloj ──────────────────────────────────────────────────────────

/** Saca efectos vencidos, devuelve a los desterrados y retira a los jinetes. */
function expire(c: Combat): void {
  for (const f of c.fighters) {
    if (!f.alive) continue;
    const wasBanished = f.effects.some((e) => e.kind === 'banish');
    f.effects = f.effects.filter((e) => e.until > c.time);
    f.shields = f.shields.filter((s) => s.until > c.time && s.amount > 0);
    if (wasBanished && !isBanished(f, c.time)) {
      f.cell = nearestFree(c, f.home, f) ?? f.home;
      emit(c, { kind: 'return', target: f.id });
    }
    if (f.summon && f.expiresAt !== null && c.time >= f.expiresAt) {
      f.alive = false;
      emit(c, { kind: 'expire', target: f.id });
    }
  }
}

function checkEnd(c: Combat): void {
  const player = aliveCount(c, 'player');
  const enemy = aliveCount(c, 'enemy');
  if (player === 0 || enemy === 0) {
    c.over = true;
    c.winner = player > 0 ? 'player' : enemy > 0 ? 'enemy' : 'draw';
  } else if (c.time >= MAX_COMBAT_TIME - 1e-9) {
    c.over = true;
    c.winner = 'draw';
  }
}

/** Avanza el combate `dt` segundos. Muta y devuelve el mismo objeto; los eventos quedan en `events`. */
export function stepCombat(c: Combat, random: Random, dt = COMBAT_DT): Combat {
  c.events = [];
  if (c.over) return c;
  c.time = Math.round((c.time + dt) * 1000) / 1000;
  expire(c);
  updateTraits(c);
  // Los lados se turnan para actuar primero, así ninguno tiene ventaja fija.
  const tick = Math.round(c.time / dt);
  const first: Side = tick % 2 === 0 ? 'player' : 'enemy';
  const order = [...c.fighters.filter((f) => f.side === first), ...c.fighters.filter((f) => f.side !== first)];
  for (const f of order) {
    if (!active(f, c.time) || c.over) continue;
    if (f.stats.maxResolve > 0) {
      f.resolve = Math.min(f.stats.maxResolve, f.resolve + resolvePerSecond(c, f) * dt);
    }
    const target = acquireTarget(c, f);
    if (!target) continue;
    if (f.abilityId && f.stats.maxResolve > 0 && f.resolve >= f.stats.maxResolve && !has(f, 'silence', c.time)) {
      f.resolve = 0;
      emit(c, { kind: 'cast', source: f.id, name: f.abilityId });
      cast(c, f, target, f.abilityId);
      if (!active(f, c.time)) continue;
    }
    const goal = acquireTarget(c, f);
    if (!goal) continue;
    if (distance(f.cell, goal.cell) <= rangeOf(c, f)) {
      f.attackTimer -= dt;
      if (f.attackTimer <= 0) {
        attack(c, f, goal, random);
        f.attackTimer += 1 / attackSpeedOf(c, f);
      }
    } else {
      f.attackTimer = Math.max(f.attackTimer, FIRST_ATTACK_DELAY / 2);
      f.moveTimer -= dt;
      if (f.moveTimer <= 0) {
        const moved = stepToward(c, f, goal);
        f.moveTimer = moved ? moveTime(c, moved) : MOVE_TIME / 2;
      }
    }
  }
  checkEnd(c);
  return c;
}

function attack(c: Combat, f: Fighter, target: Fighter, random: Random): void {
  const hits = has(f, 'double', c.time) ? 2 : 1;
  f.resolve = Math.min(f.stats.maxResolve, f.resolve + DETERMINATION_ON_ATTACK);
  for (let i = 0; i < hits && active(target, c.time); i++) {
    emit(c, { kind: 'attack', source: f.id, target: target.id });
    if (random() * 100 < memberTier(c, target, 'oriental') + terrainOf(c, target.cell).dodge) {
      emit(c, { kind: 'dodge', source: f.id, target: target.id });
      continue;
    }
    const crit = random() * 100 < memberTier(c, f, 'occidental');
    dealDamage(c, f, target, attackOf(c, f) * (crit ? CRIT_MULTIPLIER : 1), { ability: false, crit });
  }
}

/** Corre el combate hasta el final. */
export function simulateCombat(c: Combat, random: Random): Combat {
  while (!c.over) stepCombat(c, random);
  return c;
}

// ── Resultado ──────────────────────────────────────────────────────

export interface SideSummary {
  /** Unidades al empezar (sin invocaciones). */
  started: number;
  /** Unidades vivas al final (sin invocaciones), con su rango. */
  survivors: { defId: string; rank: Rank }[];
  /** Unidades caídas (sin invocaciones). */
  fallen: number;
}

export interface CombatResult {
  winner: Side | 'draw';
  time: number;
  player: SideSummary;
  enemy: SideSummary;
}

function summarize(c: Combat, side: Side): SideSummary {
  const own = c.fighters.filter((f) => f.side === side && !f.summon);
  const survivors = own.filter((f) => f.alive).map((f) => ({ defId: f.defId, rank: f.rank }));
  return { started: own.length, survivors, fallen: own.length - survivors.length };
}

export function combatResult(c: Combat): CombatResult {
  if (!c.over || !c.winner) throw new Error('El combate no terminó');
  return { winner: c.winner, time: c.time, player: summarize(c, 'player'), enemy: summarize(c, 'enemy') };
}
