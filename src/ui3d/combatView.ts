import * as THREE from 'three';
import { isBanished, type Combat, type CombatEvent, type Fighter } from '../core/combat';
import type { Actor } from './actor';
import type { World3D } from './world';
import { getArena } from '../core/data/arenas';

// Lleva un combate de core/ al mundo 3D: crea las figuras, las mueve hacia su casilla, las hace
// mirar a su objetivo y convierte cada evento del motor en animaciones y efectos.
// No decide nada del combate: solo lo muestra.

interface Timer {
  t: number;
  fn: () => void;
}

const ORB_COLOR: Record<string, number> = { oriental: 0x8fe0ff, occidental: 0xffd27a, mitico: 0xd0a0ff };

export class CombatView {
  private timers: Timer[] = [];
  /** Habilidad que se está lanzando en este paso (para darle estilo a sus escudos y curas). */
  private casting: string | null = null;

  constructor(private w: World3D, private combat: Combat) {}

  /** Arma la escena: saca lo que hubiera y pone a todos en su casilla. */
  start(): void {
    this.w.clearActors();
    this.w.setArena(getArena(this.combat.arenaId));
    this.w.setBenchVisible(false);
    this.w.setView('arena');
    this.w.highlight(null);
    for (const f of this.combat.fighters) if (f.alive) this.spawn(f, true);
  }

  private spawn(f: Fighter, snap: boolean): Actor {
    const actor = this.w.addActor(f.id, f.defId, f.rank, f.side === 'enemy', this.w.cellWorld(f.cell.row, f.cell.col));
    actor.facing = f.side === 'enemy' ? 0 : Math.PI;
    actor.root.rotation.y = actor.facing;
    if (!snap) {
      this.w.effects.dust(actor.root.position);
      this.w.effects.ring(actor.root.position, 0xd8b070, 0.8, 0.4);
    }
    return actor;
  }

  private actor(id: string | null): Actor | null {
    return id ? (this.w.actors.get(id) ?? null) : null;
  }

  private fighter(id: string | null): Fighter | null {
    return id ? (this.combat.fighters.find((f) => f.id === id) ?? null) : null;
  }

  private later(t: number, fn: () => void): void {
    this.timers.push({ t, fn });
  }

  /** Cada cuadro: tiempo de efectos programados y estado de cada figura. `dt` ya con la velocidad. */
  update(dt: number): void {
    for (const timer of this.timers) timer.t -= dt;
    const due = this.timers.filter((t) => t.t <= 0);
    this.timers = this.timers.filter((t) => t.t > 0);
    for (const t of due) t.fn();

    const time = this.combat.time;
    for (const f of this.combat.fighters) {
      let actor = this.actor(f.id);
      if (!actor) {
        if (!f.alive) continue;
        actor = this.spawn(f, false);
      }
      if (actor.dead) continue;
      if (!f.alive) {
        actor.die();
        continue;
      }
      actor.place(this.w.cellWorld(f.cell.row, f.cell.col));
      actor.setBanished(isBanished(f, time));
      actor.setShield(
        f.shields.reduce((sum, s) => (s.until > time ? sum + s.amount : sum), 0),
        f.maxHp,
      );
      actor.setSilenced(f.effects.some((e) => e.kind === 'silence' && e.until > time));
      const target = this.actor(f.targetId);
      if (!actor.moving && target && !target.dead) actor.lookAt(target.root.position);
    }
  }

  /** Convierte los eventos de un paso del motor en animaciones. */
  onEvents(events: readonly CombatEvent[]): void {
    this.casting = null;
    for (const e of events) this.handle(e);
  }

  private handle(e: CombatEvent): void {
    const fx = this.w.effects;
    switch (e.kind) {
      case 'attack': {
        const s = this.actor(e.source);
        const t = this.actor(e.target);
        if (!s || !t) return;
        s.lookAt(t.root.position);
        s.play('attack', 0.36);
        const dist = s.root.position.distanceTo(t.root.position);
        if (dist > 1.6) {
          const arrow = s.fig.weapon === 'bow';
          const travel = 0.12 + dist * 0.05;
          const origin = this.fighter(e.source)?.origin ?? 'occidental';
          this.later(0.12, () => fx.projectile(s.chestPoint(), t.chestPoint(), arrow ? 'arrow' : 'orb', ORB_COLOR[origin] ?? 0xffd27a, travel));
        }
        return;
      }
      case 'damage': {
        const t = this.actor(e.target);
        const s = this.actor(e.source);
        if (!t) return;
        const ranged = s && s.root.position.distanceTo(t.root.position) > 1.6 && !e.ability;
        const delay = ranged ? 0.12 + s!.root.position.distanceTo(t.root.position) * 0.05 + 0.1 : e.ability ? 0.05 : 0.14;
        this.later(delay, () => {
          t.flash(e.crit ? 0xffd040 : e.ability ? 0x7ab8ff : 0xff3020);
          t.play('hit', 0.2);
          fx.spark(t.chestPoint(), e.crit ? 0xffd040 : e.ability ? 0x7ab8ff : 0xffb090, e.crit ? 0.32 : 0.2);
        });
        return;
      }
      case 'dodge':
        this.later(0.12, () => this.actor(e.target)?.play('dodge', 0.25));
        return;
      case 'heal': {
        const t = this.actor(e.target);
        if (t) {
          fx.burst(t.root.position, 0x7dff8a, 12, 0.3, 0.9, 0.9);
          t.flash(0x50ff70, 0.25);
        }
        return;
      }
      case 'shield': {
        const t = this.actor(e.target);
        if (!t) return;
        if (this.casting === 'barcos-tortuga') fx.dome(t.root.position, 0x5ab0ff, 1.2);
        else fx.burst(t.root.position, 0xffe08a, 10, 0.3, 0.7, 0.7);
        return;
      }
      case 'death':
        this.actor(e.target)?.die();
        return;
      case 'expire': {
        const t = this.actor(e.target);
        if (t) {
          fx.dust(t.root.position);
          t.die();
        }
        return;
      }
      case 'banish': {
        const t = this.actor(e.target);
        if (t) {
          fx.portal(t.root.position, 1.4);
          fx.burst(t.root.position, 0xc890ff, 16, 0.3, 1.2, 0.9);
        }
        return;
      }
      case 'return': {
        const t = this.actor(e.target);
        if (t) {
          fx.portal(t.root.position, 0.8);
          fx.burst(t.root.position, 0xc890ff, 12, 0.3, 0.8, 0.7);
        }
        return;
      }
      case 'convert': {
        const s = this.actor(e.source);
        const t = this.actor(e.target);
        if (s && t) {
          fx.beam(s.chestPoint(), t.chestPoint(), 0xffd86a, 0.5);
          fx.burst(t.root.position, 0x7ab0ff, 16, 0.35, 1, 1);
          t.glow(0x5a90ff, 3);
        }
        return;
      }
      case 'silence': {
        const t = this.actor(e.target);
        if (t) fx.burst(t.topPoint(), 0xdedede, 10, 0.2, 0.3, 0.6, 0.06);
        return;
      }
      case 'nullified': {
        const t = this.actor(e.target);
        if (t) {
          fx.ring(t.root.position, 0xc890ff, 1.2, 0.5);
          t.flash(0xc890ff, 0.4);
        }
        return;
      }
      case 'passive': {
        const s = this.actor(e.source);
        if (s) {
          s.glow(0xffc070, 1.2);
          fx.burst(s.root.position, 0xffc070, 10, 0.25, 0.8, 0.8);
        }
        return;
      }
      case 'summon':
        return; // la figura aparece con polvo al sincronizar
      case 'cast':
        this.casting = e.name;
        this.cast(e.source, e.name);
        return;
    }
  }

  /** Animación propia de cada habilidad. */
  private cast(sourceId: string, ability: string): void {
    const s = this.actor(sourceId);
    const sf = this.fighter(sourceId);
    if (!s || !sf) return;
    const fx = this.w.effects;
    const t = this.actor(sf.targetId);
    const pos = s.root.position.clone();
    const allies = [...this.w.actors.values()].filter((a) => a.enemy === s.enemy && !a.dead);
    const near = (list: Actor[], r: number) => list.filter((a) => a.root.position.distanceTo(pos) <= r + 0.5);
    switch (ability) {
      case 'guadana-dragon':
        s.play('spin', 0.45);
        fx.slash(pos, 0x7dffa0, 1.1);
        fx.ring(pos, 0x7dffa0, 1.6, 0.4);
        break;
      case 'media-luna':
        s.play('cast', 0.5);
        if (t) fx.crescent(t.root.position, 0xff5a3c);
        for (const a of near(allies, 2)) a.glow(0xff6a4a, 3);
        break;
      case 'vasallos-corona':
        s.play('cast', 0.6);
        fx.burst(s.topPoint(), 0xffd86a, 14, 0.2, 0.6, 0.8);
        break;
      case 'corazon-valiente':
        s.play('cast', 0.55);
        s.glow(0x6aa8ff, 3);
        fx.ring(pos, 0x6aa8ff, 2.6, 0.7);
        fx.ring(pos, 0xffffff, 1.6, 0.5);
        break;
      case 'estandarte':
        s.play('cast', 0.6);
        fx.pillar(pos, 0xffe08a, 0.8);
        fx.ring(pos, 0xffe08a, 2.6, 0.7);
        break;
      case 'armonia':
        s.play('cast', 0.6);
        fx.ring(pos, 0xb48cff, 2.6, 0.9);
        fx.burst(pos, 0xb48cff, 20, 1.6, 0.4, 1.1);
        break;
      case 'dos-espadas':
        s.play('cast', 0.35);
        s.glow(0xff5040, 4);
        fx.spark(s.chestPoint(), 0xff5040, 0.35);
        break;
      case 'carga': {
        const reach = t ? Math.max(0.4, s.root.position.distanceTo(t.root.position) - 0.5) : 0.6;
        s.play('lunge', 0.45, reach);
        fx.dust(pos);
        this.later(0.2, () => fx.dust(s.root.position));
        break;
      }
      case 'barcos-tortuga':
        s.play('cast', 0.6);
        fx.ring(pos, 0x5ab0ff, 1.8, 0.6);
        break;
      case '95-tesis':
        s.play('cast', 0.6);
        fx.burst(s.chestPoint(), 0xfaf6e8, 28, 1.8, 0.5, 1, 0.1);
        fx.ring(pos, 0xfaf6e8, 2.6, 0.6);
        break;
      case 'carro-guerra': {
        s.speed = 10;
        s.play('lunge', 0.4, 0.3);
        for (let i = 0; i < 5; i++) this.later(i * 0.07, () => fx.dust(s.root.position));
        this.later(0.6, () => (s.speed = 2.5));
        break;
      }
      case 'veni-vidi-vici':
        s.play('cast', 0.6);
        for (const a of allies) {
          a.glow(0xff4a3a, 4);
          fx.pillar(a.root.position, 0xff4a3a, 0.7);
        }
        break;
      case 'legislador':
        s.play('cast', 0.6);
        for (const a of allies) {
          a.glow(0xffd060, 4);
          fx.pillar(a.root.position, 0xffd060, 0.7);
        }
        break;
      case 'horda':
        s.play('cast', 0.6);
        fx.ring(pos, 0xd8b070, 1.6, 0.6);
        for (let i = 0; i < 4; i++) this.later(i * 0.08, () => fx.dust(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5))));
        break;
      case 'pienso-existo':
        s.play('cast', 0.7);
        s.glow(0xc890ff, 1.5);
        fx.burst(s.topPoint(), 0xc890ff, 16, 0.25, 0.6, 0.9);
        break;
      default:
        s.play('cast', 0.5);
    }
  }
}
