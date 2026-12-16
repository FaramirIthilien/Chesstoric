import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import {
  battleReport,
  canCollectGlory,
  canRetreat,
  collectGlory,
  finishRound,
  giveUp,
  gloryFeats,
  onBrinkOfOblivion,
  placementMultiplier,
  prepareCombat,
  resilienceFeats,
  retreatRound,
} from '../src/core/round';
import { arrange, planTurn, targetEternity } from '../src/core/ai';
import { combatResult, simulateCombat, type CombatResult, type SideSummary } from '../src/core/combat';
import { baseDamage, gloryToLoyalty } from '../src/core/data/rules';
import type { GameState, PlayerState, Random, UnitInstance } from '../src/core/types';

function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const unit = (id: string, defId: string, row: number, col: number, rank: 1 | 2 | 3 = 1): UnitInstance => ({
  instanceId: id,
  defId,
  rank,
  position: { row, col },
});

/** Partida en la ronda pedida, con los cambios que el test necesite. */
function gameAt(round: number, player: Partial<PlayerState> = {}, rival: Partial<PlayerState> = {}): GameState {
  const g = createGame(seeded(1));
  return {
    ...g,
    round,
    player: { ...g.player, eternity: 3, ...player },
    rival: { ...g.rival, eternity: 3, board: [unit('r1', 'wallace', 0, 3), unit('r2', 'guan-yu', 0, 2, 2)], ...rival },
  };
}

const side = (started: number, survivors: { defId: string; rank: 1 | 2 | 3 }[]): SideSummary => ({
  started,
  survivors,
  fallen: started - survivors.length,
});

function result(winner: CombatResult['winner'], time: number, player: SideSummary, enemy: SideSummary): CombatResult {
  return { winner, time, player, enemy };
}

describe('reglas de ronda', () => {
  it('el daño base sube cada 5 rondas', () => {
    expect(baseDamage(1)).toBe(2);
    expect(baseDamage(5)).toBe(2);
    expect(baseDamage(6)).toBe(3);
    expect(baseDamage(11)).toBe(4);
  });

  it('cobrar Gloria da Gloria + 1 por cada 3', () => {
    expect(gloryToLoyalty(3)).toBe(4);
    expect(gloryToLoyalty(6)).toBe(8);
    const g = gameAt(5, { glory: 6, loyalty: 1 });
    const after = collectGlory(g);
    expect(after.player.loyalty).toBe(9);
    expect(after.player.glory).toBe(0);
    expect(canCollectGlory(after)).not.toBeNull();
  });

  it('el multiplicador por puesto depende de la diferencia de vida', () => {
    expect(placementMultiplier(80, 72)).toEqual([1, 1]);
    expect(placementMultiplier(80, 60)).toEqual([1.5, 0.5]);
    expect(placementMultiplier(60, 80)).toEqual([0.5, 1.5]);
  });
});

describe('cierre de ronda', () => {
  it('contra bandidos: ingreso, XP y sin hazañas', () => {
    const g = gameAt(1, { loyalty: 0, eternity: 1, xp: 0 });
    const after = finishRound(g, result('player', 5, side(1, [{ defId: 'wallace', rank: 1 }]), side(2, [])), seeded(2));
    expect(after.round).toBe(2);
    expect(after.player.loyalty).toBe(5 + 1);
    expect(after.player.eternity).toBe(2); // 2 de XP gratis: Eternidad I → II
    expect(after.lastRound!.player.gloryFeats).toEqual([]);
    expect(after.player.shop.filter(Boolean)).toHaveLength(5);
  });

  it('el perdedor recibe 2 + la suma de rangos de las unidades rivales vivas', () => {
    const g = gameAt(4, { hp: 100 });
    const after = finishRound(
      g,
      result('enemy', 20, side(2, []), side(2, [{ defId: 'wallace', rank: 1 }, { defId: 'guan-yu', rank: 2 }])),
      seeded(3),
    );
    expect(after.player.hp).toBe(100 - (2 + 1 + 2));
    expect(after.rival.hp).toBe(100);
    expect(after.player.lossStreak).toBe(1);
    expect(after.rival.winStreak).toBe(1);
  });

  it('Victoria impecable y fulminante suman Gloria', () => {
    const ctx = { result: 'win' as const, own: side(3, [{ defId: 'a', rank: 1 as const }, { defId: 'b', rank: 1 as const }, { defId: 'c', rank: 1 as const }]), foe: side(3, []), foeAlive: [], time: 8, vsBandits: false, opponentEternity: 3 };
    expect(gloryFeats(ctx, 1).map((f) => f.id)).toEqual(['impecable', 'fulminante']);
    expect(gloryFeats(ctx, 3).map((f) => f.id)).toContain('racha-triunfal');
  });

  it('hazañas de Resiliencia al ganar y al perder', () => {
    const win = { result: 'win' as const, own: side(2, [{ defId: 'a', rank: 1 as const }]), foe: side(4, []), foeAlive: [], time: 20, vsBandits: false, opponentEternity: 5 };
    expect(resilienceFeats(win, 3, 0).map((f) => [f.id, f.points])).toEqual([
      ['david-goliat', 2],
      ['inferioridad', 1],
      ['ultimo-en-pie', 1],
    ]);
    const loss = { ...win, result: 'loss' as const, own: side(3, []), foe: side(3, [{ defId: 'x', rank: 1 as const }]) };
    expect(resilienceFeats(loss, 3, 2).map((f) => f.id)).toEqual(['caer-peleando', 'racha-derrotas']);
  });

  it('perder peleando deja la mitad de la Gloria y da 1 refresco de honor', () => {
    const g = gameAt(5, { glory: 5, freeRerolls: 0 });
    const after = finishRound(g, result('enemy', 20, side(2, []), side(2, [{ defId: 'wallace', rank: 1 }, { defId: 'guan-yu', rank: 2 }])), seeded(4));
    expect(after.player.glory).toBe(2);
    expect(after.player.freeRerolls).toBe(1);
    expect(after.lastRound!.player.honor).toBe(true);
  });

  it('la Revancha cobra la Resiliencia en la primera victoria: XP y refrescos', () => {
    const g = gameAt(5, { resilience: 2, freeRerolls: 0, eternity: 4, xp: 0 });
    const after = finishRound(g, result('player', 20, side(2, [{ defId: 'a', rank: 1 }, { defId: 'b', rank: 1 }]), side(2, [])), seeded(5));
    expect(after.player.resilience).toBe(0);
    expect(after.player.freeRerolls).toBe(2);
    expect(after.lastRound!.player.revenge).toEqual({ xp: 4, rerolls: 2 });
    expect(after.player.xp).toBe(4 + 2);
  });

  it('Isabel da 1 de Lealtad cada 3 victorias con ella en el tablero', () => {
    let g = gameAt(1, { board: [unit('i', 'isabel', 0, 3)], isabelWins: 2, loyalty: 0 });
    g = finishRound(g, result('player', 10, side(1, [{ defId: 'isabel', rank: 1 }]), side(2, [])), seeded(6));
    expect(g.lastRound!.player.isabelBonus).toBe(1);
    expect(g.player.loyalty).toBe(5 + 1 + 1);
  });

  it('el informe de Genio militar guarda la formación rival', () => {
    const g = gameAt(4);
    const after = finishRound(g, result('player', 20, side(1, [{ defId: 'a', rank: 1 }]), side(2, [])), seeded(7));
    expect(after.player.lastSeenEnemyBoard).toEqual(g.rival.board);
  });
});

describe('Retirada y Olvido', () => {
  it('no hay Retirada contra bandidos ni después de 10 s', () => {
    expect(canRetreat(gameAt(2))).not.toBeNull();
    expect(canRetreat(gameAt(4))).toBeNull();
    expect(canRetreat(gameAt(4), 10.5)).not.toBeNull();
  });

  it('la Retirada: mitad de daño, pierde la Gloria, mitad de Resiliencia y corta la racha', () => {
    const g = gameAt(4, { hp: 100, glory: 4, resilience: 3, lossStreak: 2 });
    const after = retreatRound(g, seeded(8));
    // Rival: Wallace (1) + Guan Yu de Soldado (2); daño completo 2 + 3 = 5 → mitad hacia arriba = 3.
    expect(after.player.hp).toBe(97);
    expect(after.player.glory).toBe(0);
    expect(after.player.resilience).toBe(1);
    expect(after.player.lossStreak).toBe(0);
    expect(after.player.retreatStreak).toBe(1);
    expect(after.player.freeRerolls).toBe(0);
  });

  it('con 3 Retiradas seguidas hay aviso y la 4.ª es Olvido', () => {
    let g = gameAt(4, { retreatStreak: 2 });
    g = retreatRound(g, seeded(9));
    expect(onBrinkOfOblivion(g.player)).toBe(true);
    expect(g.winner).toBeNull();
    g = retreatRound(g, seeded(10));
    expect(g.winner).toBe('rival');
    expect(g.lastRound!.player.oblivion).toBe(true);
  });

  it('pelear hasta el final vuelve a 0 el contador de Retiradas', () => {
    const g = gameAt(4, { retreatStreak: 3 });
    const after = finishRound(g, result('enemy', 20, side(1, []), side(2, [{ defId: 'wallace', rank: 1 }])), seeded(11));
    expect(after.player.retreatStreak).toBe(0);
  });

  it('Olvido desde el menú termina la partida', () => {
    expect(giveUp(gameAt(6)).winner).toBe('rival');
  });
});

describe('Genio militar', () => {
  const genio2 = [unit('a', 'anibal', 0, 1), unit('b', 'isabel', 3, 2)];
  const genio4 = [...genio2, unit('c', 'cesar', 1, 3), unit('d', 'yi', 1, 4)];

  it('sin la sinergia o sin haber enfrentado al rival no hay informe', () => {
    expect(battleReport(gameAt(5, { board: [unit('a', 'wallace', 0, 1)] }))).toBeNull();
    expect(battleReport(gameAt(5, { board: genio2 }))).toBeNull();
  });

  it('con 2 muestra la última formación; con 4 también los cambios', () => {
    const seen = [unit('r1', 'wallace', 0, 3)];
    const report2 = battleReport(gameAt(5, { board: genio2, lastSeenEnemyBoard: seen, lastSeenEnemyRoster: seen }))!;
    expect(report2.level).toBe(1);
    expect(report2.board).toEqual(seen);
    expect(report2.bought).toEqual([]);

    const report4 = battleReport(gameAt(5, { board: genio4, lastSeenEnemyBoard: seen, lastSeenEnemyRoster: seen }))!;
    expect(report4.level).toBe(2);
    expect(report4.bought.map((c) => c.defId)).toEqual(['guan-yu']);
  });

  it('el Contraespionaje del rival bloquea el informe', () => {
    const rivalGenio6 = [
      unit('r1', 'anibal', 0, 0), unit('r2', 'isabel', 3, 1), unit('r3', 'cesar', 1, 2),
      unit('r4', 'yi', 1, 3), unit('r5', 'soliman', 1, 4), unit('r6', 'gengis', 1, 5),
    ];
    const g = gameAt(5, { board: genio2, lastSeenEnemyBoard: [], lastSeenEnemyRoster: [] }, { board: rivalGenio6 });
    expect(battleReport(g)!.blocked).toBe(true);
  });
});

describe('IA rival', () => {
  it('sube de Eternidad con las rondas', () => {
    expect(targetEternity(1)).toBe(1);
    expect(targetEternity(10)).toBe(6);
    expect(targetEternity(30)).toBe(8);
  });

  it('ubica cuerpo a cuerpo adelante y a distancia atrás, sin pasarse de su Eternidad', () => {
    const g = createGame(seeded(12));
    const player: PlayerState = {
      ...g.player,
      eternity: 2,
      board: [],
      bench: [
        { ...unit('a', 'lutero', 0, 0), position: { bench: 0 } },
        { ...unit('b', 'wallace', 0, 0), position: { bench: 1 } },
        { ...unit('c', 'guan-yu', 0, 0), position: { bench: 2 } },
        null, null, null, null, null, null,
      ],
    };
    const arranged = arrange(player);
    expect(arranged.board).toHaveLength(2);
    const lutero = arranged.board.find((u) => u.defId === 'lutero');
    if (lutero && 'row' in lutero.position) expect(lutero.position.row).toBe(3);
  });

  it('una partida completa entre IAs termina con ganador y conserva las copias del pool', () => {
    const random = seeded(13);
    let s = createGame(random);
    const total = () =>
      Object.values(s.pool).reduce((a, b) => a + b, 0) +
      [s.player, s.rival].reduce(
        (sum, p) =>
          sum +
          p.shop.filter(Boolean).length +
          [...p.board, ...p.bench.filter((u): u is UnitInstance => u !== null)].reduce((n, u) => n + 3 ** (u.rank - 1), 0),
        0,
      );
    const start = total();
    while (!s.winner && s.round < 60) {
      s = planTurn(s, random);
      const prepared = prepareCombat(s, random);
      simulateCombat(prepared.combat, random);
      s = finishRound(prepared.state, combatResult(prepared.combat), random);
      expect(total()).toBe(start);
      expect(s.player.board.length).toBeLessThanOrEqual(s.player.eternity);
      expect(s.rival.board.length).toBeLessThanOrEqual(s.rival.eternity);
    }
    expect(s.winner).not.toBeNull();
  });
});
