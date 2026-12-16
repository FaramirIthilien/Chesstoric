import { expect, test, type Page } from '@playwright/test';

// Simulador de combate: armar los dos lados con clics, correr 100 combates, mirar uno y volver.

const SIM_BUTTON = { x: 262, y: 38 };
const WATCH = { x: 1128, y: 110 };
const BATCH = { x: 1128, y: 172 };
const BACK = { x: 1128, y: 420 };
/** Casilla de la arena (8 × 7, casillas de 64 px desde x 400, y 112). */
const ARENA = (row: number, col: number) => ({ x: 400 + col * 64 + 32, y: 112 + row * 64 + 32 });
/** Entrada de la paleta: 2 columnas, filas de 30 px desde y 92. */
const PALETTE = (i: number) => ({ x: 16 + (i % 2) * 174 + 84, y: 92 + Math.floor(i / 2) * 30 + 13 });
const RANK = (r: 1 | 2 | 3) => ({ x: 16 + 56 + (r - 1) * 116, y: 92 + 9 * 30 + 18 });

type Sim = { sandbox: { player: { defId: string; rank: number }[]; enemy: { defId: string }[] }; speed?: number };
type WithGame = { chesstoric: { scene: { getScene(key: string): Sim; isActive(key: string): boolean } } };

async function click(page: Page, point: { x: number; y: number }) {
  const box = (await page.locator('#app canvas').boundingBox())!;
  await page.mouse.click(box.x + (point.x * box.width) / 1280, box.y + (point.y * box.height) / 720);
}

const active = (page: Page, key: string) =>
  page.evaluate((k) => (window as unknown as WithGame).chesstoric.scene.isActive(k), key);
const sandbox = (page: Page) =>
  page.evaluate(() => (window as unknown as WithGame).chesstoric.scene.getScene('SimulatorScene').sandbox);

test('armar dos ejércitos, simular 100 veces, mirar el combate y volver', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('#app canvas')).toBeVisible();
  await expect.poll(() => active(page, 'PlanningScene')).toBe(true);

  await click(page, SIM_BUTTON);
  await expect.poll(() => active(page, 'SimulatorScene')).toBe(true);

  // Tu lado: Boudica (índice 10) de Soldado. Rival: Guan Yu (índice 0) de Milicia.
  await click(page, PALETTE(10));
  await click(page, RANK(2));
  await click(page, ARENA(4, 3));
  await click(page, PALETTE(0));
  await click(page, RANK(1));
  await click(page, ARENA(3, 3));
  const s = await sandbox(page);
  expect(s.player).toEqual([expect.objectContaining({ defId: 'boudica', rank: 2 })]);
  expect(s.enemy).toEqual([expect.objectContaining({ defId: 'guan-yu' })]);

  await click(page, BATCH);
  await click(page, WATCH);
  await expect.poll(() => active(page, 'CombatScene')).toBe(true);
  await page.evaluate(() => {
    (window as unknown as WithGame).chesstoric.scene.getScene('CombatScene').speed = 8;
  });
  await expect.poll(() => active(page, 'SimulatorScene'), { timeout: 20_000 }).toBe(true);
  expect(await active(page, 'CombatScene')).toBe(false);

  await click(page, BACK);
  await expect.poll(() => active(page, 'PlanningScene')).toBe(true);
  expect(errors).toEqual([]);
});
