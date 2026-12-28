import { expect, test } from '@playwright/test'
import { openSection, openTransaction, prepareE2EPage } from './support'

test('Faturas em Transações consolida compras vinculadas', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  await page.getByRole('button', { name: 'Faturas', exact: true }).click()

  await expect(page.locator('.credit-cards-summary-grid')).toBeVisible()
  await expect(page).toHaveURL(/#\/transactions\?view=cards/)
  await openSection(page, /^Nubank/)
  await expect(page.getByText('Compras do mercado', { exact: true })).toBeVisible()
  await expect(page.getByText('Combustível', { exact: true })).toBeVisible()

  const summary = page.locator('.credit-cards-summary-grid')
  await expect(summary.getByText('Falta pagar', { exact: true })).toBeVisible()
  await expect(summary).toContainText('904,63')

  const invoices = page.locator('.credit-cards-premium__grid')
  await expect(invoices).toContainText('Nubank')
  await expect(invoices).toContainText('2 lançamentos')
})

test('Central de Cartões avança do mês vazio para a primeira fatura com lançamentos', async ({
  page,
}) => {
  await prepareE2EPage(page, '/transactions?view=cards')

  await openSection(page, /^Nubank/)
  await expect(page.getByText('Compras do mercado', { exact: true })).toBeVisible()
  await expect(page.getByText('Combustível', { exact: true })).toBeVisible()
})

test('seleção manual do mês atual não esconde a fatura do mês seguinte', async ({ page }) => {
  await prepareE2EPage(page, '/transactions?view=cards')

  const summary = page.locator('.credit-cards-summary-grid')
  await expect(summary).toContainText('904,63')

  await page.getByRole('button', { name: 'Mês atual' }).click()
  await expect(summary).toContainText('0,00')

  await page.getByRole('button', { name: 'Fatura do próximo mês' }).click()
  await expect(summary).toContainText('904,63')
})

test('histórico por cartão permanece visível quando a fatura selecionada está vazia', async ({
  page,
}) => {
  await prepareE2EPage(page, '/transactions?view=cards')

  const invoices = page.locator('.credit-cards-premium__grid')
  await openSection(page, /^Nubank/)
  await expect(invoices).toContainText(/Histórico do cartão\s*R\$\s*904,63/)

  await page.getByRole('button', { name: 'Mês atual' }).click()
  await expect(page.locator('.credit-cards-summary-grid')).toContainText('0,00')
  await expect(invoices).toContainText(/Histórico do cartão\s*R\$\s*904,63/)
})

test('a fatura abre o registro de pagamento dentro de Transações', async ({ page }) => {
  await prepareE2EPage(page, '/transactions?view=cards')

  await expect(page.locator('.credit-cards-summary-grid')).toContainText('904,63')
  await page.getByRole('button', { name: 'Registrar pagamento' }).click()

  const dialog = page.getByRole('dialog', { name: /Fatura Nubank/ })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Valor pago')).toHaveValue('904,63')
  await expect(dialog.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
})

test('os detalhes de uma compra abrem o cartão e o mês da fatura correta', async ({ page }) => {
  await prepareE2EPage(page, '/transactions?scope=all')
  await openTransaction(page, 'Compras do mercado')
  await page.getByRole('link', { name: 'Abrir fatura de Nubank' }).first().click()

  await expect(page).toHaveURL(/#\/transactions\?view=cards&month=\d{4}-\d{2}&card=card-nubank/)
  await expect(page.locator('.credit-cards-summary-grid')).toContainText('904,63')
  await expect(page.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
  await expect(page.getByText('Compras do mercado', { exact: true })).toBeVisible()
})

test('trocar o mês pelo endereço atualiza a fatura já aberta', async ({ page }) => {
  await prepareE2EPage(page, '/transactions?view=cards')
  const summary = page.locator('.credit-cards-summary-grid')
  await expect(summary).toContainText('904,63')

  await page.evaluate(() => {
    window.location.hash = '#/transactions?view=cards&month=2020-01'
  })
  await expect(summary).toContainText('0,00')
  await expect(page.getByText('Nada para pagar')).toBeVisible()
})

test('o antigo endereço de Cartões abre Faturas em Transações', async ({ page }) => {
  await prepareE2EPage(page, '/cards')
  await expect(page).toHaveURL(/#\/transactions\?view=cards$/)
  await expect(page.locator('.credit-cards-summary-grid')).toBeVisible()

  await page.getByRole('button', { name: 'Lançamentos', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Transações', level: 1 })).toBeVisible()
  await expect(page.locator('.transaction-list-surface')).toBeVisible()
})
