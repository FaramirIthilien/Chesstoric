import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/core/types';

// Checkpoint de la Fase 3: reclutar 3 copias, verlas fusionarse en una de Soldado y ubicarla en el
// tablero, todo con clics y arrastres sobre el canvas.

// Coordenadas del juego (1280 × 720), las mismas que usa PlanningScene.
const SHOP_CARD = (slot: number) => ({ x: 191 + slot * 182 + 85, y: 648 });
/** Punto de pantalla de un lugar del tablero o de la banca 3D: se lo pide a la escena. */
async function spot(page: Page, pos: object) {
  return page.evaluate(
    (p) =>
      (window as unknown as { chesstoric: { scene: { getScene(k: string): { screenPoint(p: object): { x: number; y: number } } } } })
        .chesstoric.scene.getScene('PlanningScene')
        .screenPoint(p),
    pos,
  );
}
const boardCell = (page: Page, row: number, col: number) => spot(page, { row, col });
const benchSlot = (page: Page, bench: number) => spot(page, { bench });

type Scene = { state: GameState; loadState(state: GameState): void };
type WithGame = { chesstoric: { scene: { getScene(key: string): Scene } } };

async function readState(page: Page): Promise<GameState> {
  return page.evaluate(
    () => (window as unknown as WithGame).chesstoric.scene.getScene('PlanningScene').state,
  );
}

/** Pasa de coordenadas del juego a coordenadas de la página (el canvas se escala para entrar). */
async function toPage(page: Page, point: { x: number; y: number }) {
  const box = (await page.locator('#app canvas:not(#world3d)').boundingBox())!;
  return { x: box.x + (point.x * box.width) / 1280, y: box.y + (point.y * box.height) / 720 };
}

async function click(page: Page, point: { x: number; y: number }) {
  const p = await toPage(page, point);
  await page.mouse.click(p.x, p.y);
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const a = await toPage(page, from);
  const b = await toPage(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app canvas:not(#world3d)')).toBeVisible();
  await expect.poll(() => readState(page).then((s) => s?.player?.shop.length ?? 0)).toBe(5);
});

test('reclutar desde la tienda cobra Lealtad y pone la unidad en la banca', async ({ page }) => {
  const before = await readState(page);
  const card = before.player.shop[0]!;
  await click(page, SHOP_CARD(0));
  const after = await readState(page);
  expect(after.player.loyalty).toBeLessThan(before.player.loyalty);
  expect(after.player.bench[0]).toMatchObject({ defId: card, rank: 1 });
  expect(after.player.shop[0]).toBeNull();
});

test('3 copias de Milicia se fusionan en un Soldado y la unidad se puede llevar al tablero', async ({ page }) => {
  await page.evaluate(() => {
    const scene = (window as unknown as WithGame).chesstoric.scene.getScene('PlanningScene');
    const s = scene.state;
    scene.loadState({
      ...s,
      player: { ...s.player, loyalty: 3, shop: ['guan-yu', 'guan-yu', 'guan-yu', null, null] },
    });
  });

  for (const slot of [0, 1, 2]) await click(page, SHOP_CARD(slot));
  let state = await readState(page);
  expect(state.player.loyalty).toBe(0);
  expect(state.player.bench[0]).toMatchObject({ defId: 'guan-yu', rank: 2 });
  expect(state.player.bench.filter((u) => u !== null)).toHaveLength(1);

  await drag(page, await benchSlot(page, 0), await boardCell(page, 1, 3));
  state = await readState(page);
  expect(state.player.board).toEqual([
    expect.objectContaining({ defId: 'guan-yu', rank: 2, position: { row: 1, col: 3 } }),
  ]);
});

test('arrastrar una unidad a la tienda la vende', async ({ page }) => {
  await click(page, SHOP_CARD(0));
  const before = await readState(page);
  await drag(page, await benchSlot(page, 0), SHOP_CARD(2));
  const after = await readState(page);
  expect(after.player.bench.every((u) => u === null)).toBe(true);
  expect(after.player.loyalty).toBeGreaterThan(before.player.loyalty);
});
