import { test, expect } from '@playwright/test'
import {
  expectElementInsideViewport,
  expectNavigationControlsInsideViewport,
  expectNoHorizontalOverflow,
  goToRoute,
  prepareE2EPage,
} from './support'

const routes = [
  ['/dashboard', '.dashboard-premium'],
  ['/transactions?view=cards', '.credit-cards-premium'],
  ['/transactions', '.transactions-premium'],
  ['/categories', '.categories-premium'],
  ['/goals', '.goals-premium'],
  ['/savings', '.savings-premium'],
  ['/budgets', '.budgets-premium'],
  ['/reports', '.reports-premium'],
  ['/profile', '.profile-premium'],
]

test('principais telas permanecem contidas na largura móvel', async ({ page }) => {
  await prepareE2EPage(page)

  for (const [route, selector] of routes) {
    await test.step(route, async () => {
      await goToRoute(page, route, selector)
      await expectNoHorizontalOverflow(page)
    })
  }
})

test('navegação inferior e menu Mais continuam acessíveis', async ({ page }) => {
  await prepareE2EPage(page)

  const bottomNavigation = page.locator('.aurora-bottom-nav')
  await expect(bottomNavigation).toBeVisible()
  await expectNavigationControlsInsideViewport(bottomNavigation)

  await bottomNavigation.getByRole('button', { name: 'Mais', exact: true }).click()

  const drawer = page.getByRole('dialog', { name: 'Mais opções de navegação' })
  await expect(drawer).toBeVisible()
  await expectElementInsideViewport(drawer)

  await drawer.getByRole('link', { name: 'Relatórios' }).click()
  await expect(page).toHaveURL(/#\/reports$/)
  await expect(page.locator('.reports-premium')).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await expect(bottomNavigation.getByRole('button', { name: 'Mais', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  await expectNoHorizontalOverflow(page)
})

test('rotação retrato-paisagem não cria overflow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-390', 'Cenário de rotação executado uma vez.')

  await prepareE2EPage(page, '/transactions?view=cards')
  await expect(page.locator('.credit-cards-premium')).toBeVisible()

  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(180)
  await expectNoHorizontalOverflow(page)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(180)
  await expectNoHorizontalOverflow(page)
})

test('controles de período dos Relatórios permanecem alinhados no mobile', async ({ page }) => {
  await prepareE2EPage(page, '/reports')

  const ends = [/^Primeiro mês do relatório/, /^Último mês do relatório/].map((name) =>
    page.getByRole('button', { name }),
  )
  for (const end of ends) await expectElementInsideViewport(end)
  await expectNoHorizontalOverflow(page)

  const [from, to] = await Promise.all(ends.map((end) => end.boundingBox()))
  expect(Math.abs(from.width - to.width)).toBeLessThanOrEqual(1)
  expect(Math.abs(from.y - to.y)).toBeLessThanOrEqual(1)
})

test('trocar de aba abre a nova tela no topo e marca onde a pessoa está', async ({ page }) => {
  await prepareE2EPage(page, '/dashboard')
  const main = page.locator('.aurora-main')
  const bar = page.locator('.aurora-bottom-nav')
  await expect(page.getByRole('heading', { name: /^Início/, level: 1 })).toBeVisible()
  await main.evaluate((element) => element.scrollTo({ top: 1500, behavior: 'instant' }))
  await bar.getByRole('link', { name: 'Transações' }).click()
  await expect(page.getByRole('heading', { name: 'Transações', level: 1 })).toBeInViewport()
  expect(await main.evaluate((element) => element.scrollTop)).toBe(0)

  await bar.getByRole('button', { name: 'Mais', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Orçamentos' }).click()
  await expect(bar.getByRole('button', { name: 'Mais', exact: true })).toHaveAttribute(
    'aria-current',
    'true',
  )
})
