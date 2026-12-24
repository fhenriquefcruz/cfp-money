import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, prepareE2EPage } from './support'

const month = (offset) => {
  const date = new Date()
  const target = new Date(date.getFullYear(), date.getMonth() + offset, 15)
  return [target.getFullYear(), String(target.getMonth() + 1).padStart(2, '0'), '15'].join('-')
}

test('compra parcelada vira despesas com valor, data e pagamento próprios', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  const mobileOpener = page.getByRole('button', { name: 'Adicionar nova transação' })
  const opener = (await mobileOpener.isVisible())
    ? mobileOpener
    : page.getByRole('button', { name: 'Nova transação', exact: true })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  await dialog.locator('#transaction-amount').fill('30000')
  await dialog.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Bike nova')
  await dialog.getByRole('button', { name: /Alimentação/ }).click()
  await dialog.getByLabel('Pagamento', { exact: true }).selectOption('credit_card')
  await dialog.getByLabel('Cartão cadastrado', { exact: true }).selectOption('card-nubank')
  await dialog.getByLabel('Parcelado', { exact: true }).check()
  await dialog.getByLabel('Data do primeiro pagamento (opcional)', { exact: true }).fill(month(1))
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
  const section = page.getByRole('region', { name: 'Parcelas do cartão' })
  await expect(section).toContainText('R$ 150,00 no mês')
  await expect(section).toContainText('R$ 175,50 em 1 parcela')
  await section.getByRole('button', { name: 'Marcar como paga: Bike nova 1/2' }).click()
  await expect(section.getByRole('button', { name: /pendente: Bike nova 1\/2/ })).toBeVisible()
  await expect(section).toContainText('R$ 0,00 a pagar')
  await expectNoHorizontalOverflow(page)
})
