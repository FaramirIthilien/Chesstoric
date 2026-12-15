import { expect, test } from '@playwright/test';

// Verifica que Vite + Phaser + PlanningScene arrancan juntos en el navegador.
test('el juego arranca y dibuja la pantalla de planificación sin errores', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');

  const canvas = page.locator('#app canvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('width', '1280');
  await expect(canvas).toHaveAttribute('height', '720');

  // Dejamos correr algunos frames para que PlanningScene ejecute create().
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
