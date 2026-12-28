import { expect, test } from '@playwright/test'
import { prepareE2EPage } from '../support.js'

const FIXED_TIME = new Date('2026-09-15T12:00:00-04:00')

const ROUTES = [
  ['dashboard', '/dashboard', '.dashboard-premium'],
  ['accounts', '/accounts', 'main section[aria-label="Contas ativas"]'],
  ['money', '/money', '.money-premium'],
  ['cards', '/transactions?view=cards', '.credit-cards-premium'],
  ['transactions', '/transactions', '.transactions-premium'],
  ['categories', '/categories', '.categories-premium'],
  ['goals', '/goals', '.goals-premium'],
  ['savings', '/savings', '.savings-premium'],
  ['investments', '/investments', '.investments-premium'],
  ['budgets', '/budgets', '.budgets-premium'],
  ['reports', '/reports', '.reports-premium'],
  ['profile', '/profile', '.profile-premium'],
]

async function expectDashboardOperationalLayout(page, projectName) {
  const geometry = await page.evaluate(() => {
    const payments = document.querySelector('.payment-control-card')?.getBoundingClientRect()
    const savings = document.querySelector('.dashboard-savings-card')?.getBoundingClientRect()

    return {
      payments: payments
        ? { top: payments.top, bottom: payments.bottom, left: payments.left, right: payments.right }
        : null,
      savings: savings
        ? { top: savings.top, bottom: savings.bottom, left: savings.left, right: savings.right }
        : null,
    }
  })

  expect(geometry.payments).not.toBeNull()
  expect(geometry.savings).not.toBeNull()

  if (projectName === 'visual-desktop-chromium') {
    expect(Math.abs(geometry.payments.top - geometry.savings.top)).toBeLessThanOrEqual(2)
    expect(geometry.payments.right).toBeLessThanOrEqual(geometry.savings.left)
    return
  }

  expect(geometry.savings.top).toBeGreaterThan(geometry.payments.bottom)
}

async function expectDashboardPremiumVisualization(page) {
  const resultButton = page.getByRole('button', { name: 'Resultado', exact: true })
  const flowButton = page.getByRole('button', { name: 'Fluxo', exact: true })
  const chartAreas = page.locator('.dashboard-finance-chart .recharts-area-area')

  await expect(resultButton).toBeVisible()
  await resultButton.click()
  await expect(resultButton).toHaveAttribute('aria-pressed', 'true')
  await expect(chartAreas).toHaveCount(1)

  await flowButton.click()
  await expect(flowButton).toHaveAttribute('aria-pressed', 'true')
  await expect(chartAreas).toHaveCount(2)

  await expect(page.getByText(/A média considera os últimos 3 meses/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Money', exact: true })).toBeVisible()
}

async function prepareVisualPage(page, route, selector) {
  await page.clock.install({ time: FIXED_TIME })
  await prepareE2EPage(page, route)
  await expect(page.locator(selector)).toBeVisible()

  if (route === '/goals') {
    await expect(
      page.locator('.goals-card-grid').getByText('Entrada do carro', { exact: true }),
    ).toBeVisible()
  }

  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
}

for (const [name, route, selector] of ROUTES) {
  test(`${name} mantém baseline visual`, async ({ page }, testInfo) => {
    await prepareVisualPage(page, route, selector)

    if (name === 'dashboard') {
      await expectDashboardOperationalLayout(page, testInfo.project.name)
    }

    if (name === 'accounts') {
      await expect(
        page.getByText('Nenhuma conta ativa. Cadastre sua primeira conta.'),
      ).toBeVisible()
      await page.getByRole('button', { name: 'Nova conta', exact: true }).click()
      const form = page.getByRole('dialog', { name: 'Nova conta' })
      await form.getByLabel('Nome da conta').fill('Corretora fictícia visual')
      await form.getByLabel('Tipo de conta').selectOption('broker')
      await form.getByLabel('Instituição').fill('Instituição fictícia')
      await form.getByLabel('Saldo inicial (R$)').fill('125,37')
      await form.getByRole('button', { name: 'Criar conta' }).click()
      await expect(form).toBeHidden()
      await expect(
        page.getByRole('article', { name: 'Conta Corretora fictícia visual' }),
      ).toContainText('125,37')
    }

    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      maxDiffPixelRatio: 0.002,
    })

    if (name === 'dashboard') {
      // No celular as seções começam fechadas; abre as duas para conferir os gráficos.
      for (const name of [/^Para onde foi o dinheiro/, /^Evolução dos meses/]) {
        const section = page.getByRole('button', { name })
        if ((await section.getAttribute('aria-expanded')) === 'false') await section.click()
      }
      await expectDashboardPremiumVisualization(page)

      const chartGrid = page.locator('.aurora-card:has(> div .dashboard-finance-chart)')
      if (testInfo.project.name.includes('mobile')) {
        // Mais alto que o celular: sem isso, a metade de baixo sai vazia e a barra o cobre.
        const { height } = await chartGrid.boundingBox()
        await page.setViewportSize({ width: 390, height: Math.ceil(height) + 200 })
        await page.waitForTimeout(400)
      }
      await chartGrid.evaluate((element) => element.scrollIntoView({ block: 'start' }))
      await expect(chartGrid).toHaveScreenshot('dashboard-charts.png', {
        animations: 'disabled',
        caret: 'hide',
        maxDiffPixelRatio: 0.002,
      })
    }

    await testInfo.attach(`${name}-viewport`, {
      body: Buffer.from(
        JSON.stringify(
          {
            project: testInfo.project.name,
            viewport: page.viewportSize(),
            route,
            fixedTime: FIXED_TIME.toISOString(),
          },
          null,
          2,
        ),
      ),
      contentType: 'application/json',
    })
  })
}

test('apresentação e entrada mantêm baseline visual', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cfp_e2e_guest', '1'))
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.goto('./#/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /Seu dinheiro faz mais sentido/ })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  await expect(page).toHaveScreenshot('landing.png', { fullPage: true })

  await page.getByRole('link', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Continue com clareza.' })).toBeVisible()
  // No celular, camada própria: o texto não depende da suavização LCD da máquina que roda o teste.
  await page.addStyleTag({
    content: '@media (max-width: 1023px) { main { will-change: transform } }',
  })
  await page.waitForTimeout(700)
  await expect(page).toHaveScreenshot('login.png', { fullPage: true })
})
