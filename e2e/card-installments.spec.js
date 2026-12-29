import { expect, test } from '@playwright/test'
import {
  openTransaction,
  expectNoHorizontalOverflow,
  prepareE2EPage,
  newTransactionButton,
  openSection,
} from './support'

const month = (offset) => {
  const date = new Date()
  const target = new Date(date.getFullYear(), date.getMonth() + offset, 15)
  return [target.getFullYear(), String(target.getMonth() + 1).padStart(2, '0'), '15'].join('-')
}

test('compra parcelada vira despesas com valor, data e pagamento próprios', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  const opener = await newTransactionButton(page)
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  await dialog.locator('#transaction-amount').fill('30000')
  await dialog.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Bike nova')
  await dialog.getByRole('button', { name: /Alimentação/ }).click()
  await dialog.getByLabel('Pagamento', { exact: true }).selectOption('credit_card')
  await dialog.getByLabel('Qual cartão?', { exact: true }).selectOption('card-nubank')
  await dialog.getByLabel('Parcelado', { exact: true }).check()
  await dialog.getByLabel('Quando paga a primeira parcela?', { exact: true }).fill(month(1))
  await dialog.getByLabel('Valor da parcela 2', { exact: true }).fill('17550')
  await expect(dialog.getByText(/Soma das parcelas/)).toContainText('325,50')
  await expectNoHorizontalOverflow(page)
  await dialog.getByRole('button', { name: 'Criar 2 parcelas' }).click()
  await expect(dialog).toBeHidden()

  await page.evaluate(
    (key) => {
      window.location.hash = `#/transactions?view=cards&month=${key}`
    },
    month(1).slice(0, 7),
  )
  await openSection(page, /^Nubank/)
  const section = page.getByRole('region', { name: 'Parcelas do cartão' })
  await expect(section).toContainText('R$ 150,00 no mês')
  await expect(section).toContainText('R$ 175,50 em 1 parcela')
  await section.getByRole('button', { name: 'Marcar como paga: Bike nova 1/2' }).click()
  await expect(section.getByRole('button', { name: /pendente: Bike nova 1\/2/ })).toBeVisible()
  await expect(section).toContainText('R$ 0,00 a pagar')
  await expectNoHorizontalOverflow(page)

  // A segunda parcela passa para um mês depois.
  await page.evaluate(() => {
    window.location.hash = '#/transactions'
  })
  await page.getByRole('button', { name: 'Ver próximo mês' }).click()
  await page.getByRole('button', { name: 'Ver próximo mês' }).click()
  const edit = page.getByRole('button', { name: 'Editar transação Bike nova' })
  // Espera a lista trocar de mês: a parcela anterior ainda aparece enquanto some com a animação,
  // e o toque cairia nela.
  await expect(page.getByText('1/2', { exact: true })).toHaveCount(0)
  await expect(page.getByText('2/2', { exact: true })).toBeVisible()
  await openTransaction(page, 'Bike nova')
  await edit.first().click()
  const series = page.getByRole('dialog', { name: 'Editar compra parcelada' })
  await expect(series.getByLabel('Quando você vai pagar?', { exact: true })).toHaveValue(month(2))
  await series.getByLabel('Quando você vai pagar?', { exact: true }).fill(month(3))
  await expectNoHorizontalOverflow(page)
  await series.getByRole('button', { name: 'Aplicar alterações' }).click()
  await expect(series).toBeHidden()
  await expect(edit).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver próximo mês' }).click()
  await openTransaction(page, 'Bike nova')
  await expect(edit.first()).toBeVisible()
})

test('compra no cartão de outra pessoa aparece no mês em que será paga', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  await (await newTransactionButton(page)).click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  await dialog.locator('#transaction-amount').fill('25000')
  await dialog.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Tênis')
  await dialog.getByRole('button', { name: /Alimentação/ }).click()
  await dialog.getByLabel('Pagamento', { exact: true }).selectOption('credit_card')
  await dialog.getByLabel('Quando você vai pagar?', { exact: true }).fill(month(1))
  await dialog.getByLabel('De quem é o cartão? (opcional)').fill('Cartão da Ana')
  await expectNoHorizontalOverflow(page)
  await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: 'Compra salva!' })).toBeVisible()

  await expect(page.getByText('Tênis', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver próximo mês' }).click()
  await expect(page.getByText('Tênis', { exact: true }).first()).toBeVisible()
})
