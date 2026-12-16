import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/core/types';

// Fases 4 a 6: una ronda completa desde la UI (planificación → combate → resumen → planificación)
// y el fin de partida con Olvido.

const FIGHT_BUTTON = { x: 1128, y: 110 };
const OBLIVION_BUTTON = { x: 1128, y: 372 };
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
const SUMMARY_CONTINUE = { x: 640, y: 360 - 210 + 390 };

type Planning = { state: GameState };
type WithGame = {
  chesstoric: {
    scene: { getScene(key: string): Planning & { speed?: number; skip?(): void }; isActive(key: string): boolean };
  };
};

async function readState(page: Page): Promise<GameState> {
  return page.evaluate(() => (window as unknown as WithGame).chesstoric.scene.getScene('PlanningScene').state);
}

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

test('una ronda contra bandidos: combate, resumen e ingreso', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await click(page, SHOP_CARD(0));
  await drag(page, await benchSlot(page, 0), await boardCell(page, 0, 3));
  expect((await readState(page)).player.board).toHaveLength(1);

  await click(page, FIGHT_BUTTON);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as WithGame).chesstoric.scene.isActive('CombatScene')))
    .toBe(true);
  // Termina el combate al instante: el navegador de los tests no tiene placa de video y dibuja lento.
  await page.evaluate(() => {
    (window as unknown as WithGame).chesstoric.scene.getScene('CombatScene').skip!();
  });

  await expect.poll(() => readState(page).then((s) => s.round), { timeout: 20_000 }).toBe(2);
  const state = await readState(page);
  expect(state.lastRound?.round).toBe(1);
  expect(state.lastRound?.vsBandits).toBe(true);
  expect(state.player.eternity).toBe(2);
  expect(state.player.loyalty).toBeGreaterThanOrEqual(5);

  await click(page, SUMMARY_CONTINUE);
  expect(errors).toEqual([]);
});

test('el Olvido pide confirmación y termina la partida', async ({ page }) => {
  await click(page, OBLIVION_BUTTON);
  expect((await readState(page)).winner).toBeNull();
  await click(page, OBLIVION_BUTTON);
  expect((await readState(page)).winner).toBe('rival');
});
