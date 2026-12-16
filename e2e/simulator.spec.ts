import { expect, test, type Page } from '@playwright/test';

// Simulador de combate: armar los dos lados con clics, correr 100 combates, mirar uno y volver.

const SIM_BUTTON = { x: 268, y: 38 };
const WATCH = { x: 1128, y: 110 };
const BATCH = { x: 1128, y: 172 };
const BACK = { x: 1128, y: 420 };

type Point = { x: number; y: number };
type Sim = {
  sandbox: { player: { defId: string; rank: number }[]; enemy: { defId: string }[] };
  speed?: number;
  skip?(): void;
  arenaPoint(row: number, col: number): Point;
  palettePoint(i: number): Point;
  rankPoint(r: number): Point;
};
type WithGame = { chesstoric: { scene: { getScene(key: string): Sim; isActive(key: string): boolean } } };

async function click(page: Page, point: { x: number; y: number }) {
  const box = (await page.locator('#app canvas:not(#world3d)').boundingBox())!;
  await page.mouse.click(box.x + (point.x * box.width) / 1280, box.y + (point.y * box.height) / 720);
}

/** Pide a SimulatorScene dónde está cada cosa (la arena está en perspectiva). */
const simPoint = (page: Page, kind: 'arena' | 'palette' | 'rank', a: number, b = 0) =>
  page.evaluate(
    ([k, x, y]) => {
      const sim = (window as unknown as WithGame).chesstoric.scene.getScene('SimulatorScene');
      return k === 'arena' ? sim.arenaPoint(x as number, y as number) : k === 'palette' ? sim.palettePoint(x as number) : sim.rankPoint(x as number);
    },
    [kind, a, b] as const,
  );
const active = (page: Page, key: string) =>
  page.evaluate((k) => (window as unknown as WithGame).chesstoric.scene.isActive(k), key);
const sandbox = (page: Page) =>
  page.evaluate(() => (window as unknown as WithGame).chesstoric.scene.getScene('SimulatorScene').sandbox);

test('armar dos ejércitos, simular 100 veces, mirar el combate y volver', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#app canvas:not(#world3d)')).toBeVisible();
  await expect.poll(() => active(page, 'PlanningScene')).toBe(true);

  await click(page, SIM_BUTTON);
  await expect.poll(() => active(page, 'SimulatorScene')).toBe(true);

  // Tu lado: Boudica (índice 10) de Soldado. Rival: Guan Yu (índice 0) de Milicia.
  await click(page, await simPoint(page, 'palette', 10));
  await click(page, await simPoint(page, 'rank', 2));
  await click(page, await simPoint(page, 'arena', 4, 3));
  await click(page, await simPoint(page, 'palette', 0));
  await click(page, await simPoint(page, 'rank', 1));
  await click(page, await simPoint(page, 'arena', 3, 3));
  const s = await sandbox(page);
  expect(s.player).toEqual([expect.objectContaining({ defId: 'boudica', rank: 2 })]);
  expect(s.enemy).toEqual([expect.objectContaining({ defId: 'guan-yu' })]);

  await click(page, BATCH);
  await click(page, WATCH);
  await expect.poll(() => active(page, 'CombatScene')).toBe(true);
  await page.evaluate(() => {
    (window as unknown as WithGame).chesstoric.scene.getScene('CombatScene').skip!();
  });
  await expect.poll(() => active(page, 'SimulatorScene'), { timeout: 20_000 }).toBe(true);
  expect(await active(page, 'CombatScene')).toBe(false);

  await click(page, BACK);
  await expect.poll(() => active(page, 'PlanningScene')).toBe(true);
  expect(errors).toEqual([]);
});
