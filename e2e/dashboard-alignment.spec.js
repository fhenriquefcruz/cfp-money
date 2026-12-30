import { expect, test } from '@playwright/test'
import { newTransactionButton, prepareE2EPage } from './support'

// Cartões desencaixados já voltaram mais de uma vez: a medida trava o alinhamento.
for (const width of [320, 390, 820, 1024, 1280, 1440, 1920]) {
  test(`cartões do Início ficam alinhados em ${width}px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-390', 'A largura é definida pelo próprio teste.')
    await page.setViewportSize({ width, height: 900 })
    await prepareE2EPage(page, '/dashboard')
    await expect(page.getByRole('heading', { name: /Para onde foi o dinheiro/ })).toBeVisible()

    // A entrada animada desloca os cartões; mede quando ela termina.
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.dashboard-premium [style*="opacity"]')].every(
        (item) => getComputedStyle(item).opacity === '1' && !/translate/.test(item.style.transform),
      ),
    )
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.dashboard-premium .aurora-card')]
        .filter((card) => !card.parentElement.closest('.aurora-card'))
        .map((card) => {
          const { left, right, top, bottom } = card.getBoundingClientRect()
          return { left, right, top, bottom, radius: getComputedStyle(card).borderRadius }
        }),
    )
    const rows = []
    for (const box of boxes) {
      const row = rows.find(([first]) => Math.abs(first.top - box.top) <= 1)
      if (row) row.push(box)
      else rows.push([box])
    }
    const [{ left, right }] = boxes
    const splits = new Set()

    for (const row of rows) {
      row.sort((first, second) => first.left - second.left)
      expect(Math.abs(row[0].left - left)).toBeLessThanOrEqual(1)
      expect(Math.abs(row.at(-1).right - right)).toBeLessThanOrEqual(1)
      for (const box of row) expect(Math.abs(box.bottom - row[0].bottom)).toBeLessThanOrEqual(1)
      if (row.length > 1) splits.add(Math.round(row[0].right))
    }
    expect(rows.length).toBeGreaterThan(3)
    expect(splits.size).toBeLessThanOrEqual(1)
    expect(new Set(boxes.map((box) => box.radius)).size).toBe(1)
  })
}

test('no celular o Início traz contas e evolução abertas e resume o resto', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-390', 'Vale para a largura do celular.')
  await prepareE2EPage(page, '/dashboard')

  await expect(page.getByRole('heading', { name: /^Contas do mês/ })).toContainText(
    'para confirmar',
  )
  await expect(page.getByText(/^0 de 2 contas pagas/)).toBeVisible()
  await expect(page.getByRole('button', { name: /recebeu .* gastou/ })).toHaveCount(6)
  await expect(page.getByRole('button', { name: /^Metas/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  const screens = await page.evaluate(
    () => document.querySelector('main').scrollHeight / window.innerHeight,
  )
  expect(screens).toBeLessThan(3)
})

test('a folhinha marca a conta como paga sem sair do Início', async ({ page }) => {
  await prepareE2EPage(page, '/dashboard')
  const pay = page.getByRole('button', { name: /^Marcar .* como paga$/ })
  await pay.click()
  await expect(page.getByText(/^1 de 2 contas pagas/)).toBeVisible()
  await expect(pay).toHaveCount(0)
})

test('limite estourado aparece em primeiro lugar no próximo passo do Início', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  await (await newTransactionButton(page)).click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  await dialog.locator('#transaction-amount').fill('200000')
  await dialog.getByRole('textbox', { name: 'Descrição' }).fill('Festa')
  await dialog.getByRole('button', { name: /Alimentação/ }).click()
  await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(dialog).toBeHidden()

  await page.evaluate(() => (window.location.hash = '#/dashboard'))
  const nextStep = page.getByRole('region', { name: 'Próximo passo' })
  await expect(nextStep).toContainText(/^Alimentação passou .* do limite/)
  await page.getByRole('link', { name: 'Revisar orçamento' }).click()
  await expect(page.getByRole('heading', { name: 'Orçamento', level: 1 })).toBeVisible()
})

test('o Início leva ao relatório do mês exibido e abre o formulário de transação', async ({
  page,
}) => {
  await prepareE2EPage(page, '/dashboard')
  await page.getByRole('button', { name: 'Visualizar mês anterior' }).click()
  const report = page.getByRole('link', { name: /^Relatório de/ })
  const address = await report.getAttribute('href')
  expect(address).toMatch(/from=(\d{4}-\d{2})&to=\1$/)
  await report.click()
  await expect(page.getByRole('heading', { name: 'Relatórios', level: 1 })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`${address.replace('?', '\\?')}$`))

  await page.evaluate(() => (window.location.hash = '#/dashboard'))
  await page.getByRole('link', { name: 'Nova transação', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Nova transação' })).toBeVisible()
  await expect(page).toHaveURL(/#\/transactions$/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.transaction-tools')).toBeFocused()
})

test('o endereço antigo do Money leva ao Início', async ({ page }) => {
  await prepareE2EPage(page, '/money')
  await expect(page).toHaveURL(/#\/dashboard$/)
})

test('o botão Relatório diz o mês: sempre no toque, ao apontar com o mouse', async ({ page }) => {
  await prepareE2EPage(page, '/dashboard')
  const report = page.getByRole('link', { name: /^Relatório de/ })
  const month = report.getByText(/^de /)
  const touch = await page.evaluate(() => matchMedia('(hover: none)').matches)
  if (!touch) {
    await expect(month).toBeHidden()
    await report.hover()
  }
  await expect(month).toBeVisible()
  expect((await month.boundingBox()).height).toBeGreaterThan(12)
})
