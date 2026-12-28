import { expect, test } from '@playwright/test'
import { newTransactionButton, openSection, openTransaction, prepareE2EPage } from './support'

test.describe('Navegação mensal de Transações', () => {
  test('mostra o mês em foco e navega por setas', async ({ page }) => {
    await prepareE2EPage(page, '/transactions')

    const monthCard = page.getByRole('group', { name: 'Mês exibido' })
    await expect(monthCard).toBeVisible()

    const initialTitle = await monthCard.locator('p').first().textContent()

    await page.getByRole('button', { name: 'Ver mês anterior' }).click()
    await expect(monthCard).toBeVisible()

    const previousTitle = await monthCard.locator('p').first().textContent()
    expect(previousTitle).not.toBe(initialTitle)

    await page.getByRole('button', { name: 'Ver próximo mês' }).click()
    await expect(monthCard.locator('p').first()).toHaveText(initialTitle || '')
  })

  test('períodos amplos ficam dentro dos filtros e saem da barra principal', async ({ page }) => {
    await prepareE2EPage(page, '/transactions')

    await expect(page.getByRole('button', { name: 'Últimos 3 meses' })).toHaveCount(0)
    await page.getByRole('button', { name: /Filtros/ }).click()

    const period = page.getByLabel('Período')
    await expect(period).toBeVisible()
    await period.selectOption('last_3_months')

    await expect(page.getByText('Período filtrado')).toBeVisible()
    await expect(page.getByText('Últimos 3 meses').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Voltar à navegação mensal' })).toBeVisible()
  })
})

test('a lista aparece na primeira tela e o formulário começa pelo valor', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  const list = page.locator('.transaction-list-surface')
  await expect(list).toBeVisible()
  const { top, screen } = await list.evaluate((element) => ({
    top: element.getBoundingClientRect().top,
    screen: window.innerHeight,
  }))
  expect(top).toBeLessThan(screen)

  // Filtrar pelo gráfico, que fica depois da lista, leva de volta ao resultado.
  const chart = page.getByRole('region', { name: 'Composição dos gastos filtrados' })
  await openSection(page, /^Onde estão os gastos/)
  await chart.locator('.category-composition-item').first().press('Enter')
  await expect(page.getByRole('button', { name: /^Remover filtro/ }).first()).toBeInViewport()
  await page.keyboard.press('Tab')
  await expect(page.getByPlaceholder('Buscar transação...')).toBeFocused()

  await (await newTransactionButton(page)).click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  const position = async (selector) => (await dialog.locator(selector).boundingBox()).y
  expect(await position('#transaction-amount')).toBeLessThan(await position('#transaction-account'))
})

test('ações em massa acompanham a rolagem e não ficam atrás da barra', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  // No celular, a caixa de seleção aparece ao abrir a linha.
  await openTransaction(page, 'Aluguel')
  await page.getByRole('checkbox', { name: 'Selecionar Aluguel' }).check()
  const pay = page.getByRole('button', { name: 'Marcar como pagas' })
  await expect(pay).toBeInViewport({ ratio: 1 })
  await pay.click({ trial: true })
})
