import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

test('a espera diz o que está sendo feito e não usa rodinha', async ({ page }) => {
  let release
  const held = new Promise((resolve) => (release = resolve))
  await page.route(/\/(assets\/Goals|src\/components\/Goals)[^/]*\.jsx?/, async (route) => {
    await held
    await route.continue()
  })
  await prepareE2EPage(page, '/dashboard')
  await page.evaluate(() => {
    window.location.hash = '#/goals'
  })
  await expect(page.getByRole('status').filter({ hasText: 'Abrindo a tela' })).toBeVisible()
  await expect(page.locator('.animate-spin')).toHaveCount(0)
  release()
  await expect(page.getByRole('heading', { name: 'Metas', level: 1 })).toBeVisible()
})

test('o botão responde ao toque antes de qualquer trabalho', async ({ page }) => {
  await prepareE2EPage(page, '/goals')
  const button = page.getByRole('button', { name: /Nova meta/ }).first()
  await button.hover()
  await page.mouse.down()
  const pressed = await button.evaluate(async (element) => {
    await new Promise(requestAnimationFrame)
    return Number(getComputedStyle(element).opacity)
  })
  expect(pressed).toBeLessThan(1)
  await page.mouse.up()
  await expect(page.getByRole('dialog', { name: 'Nova meta' })).toBeVisible()
})
