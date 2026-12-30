import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, newTransactionButton, prepareE2EPage } from './support'

test('cadastra um cartão só com o nome, escolhe como principal e ele já vem na compra', async ({
  page,
}) => {
  await prepareE2EPage(page, '/transactions?view=cards')
  const wallet = page.getByRole('region', { name: 'Meus cartões' })
  await expect(wallet.getByRole('button', { name: /Nubank/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.getByRole('button', { name: 'Cadastrar cartão', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar cartão' })
  await dialog.getByLabel('Nome do cartão').fill('Elo Nanquim')
  await expect(dialog.locator('[data-brand="black"]')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await dialog.getByRole('button', { name: 'Salvar cartão' }).click()
  await expect(dialog).toBeHidden()

  await wallet.getByRole('button', { name: /Elo Nanquim/ }).click()
  await page.getByRole('button', { name: 'Usar como principal' }).click()
  await expect(wallet.getByRole('button', { name: /Elo Nanquim/ })).toContainText('Principal')
  await expect(page.getByRole('button', { name: 'Usar como principal' })).toHaveCount(0)

  await page.evaluate(() => {
    window.location.hash = '#/transactions'
  })
  await (await newTransactionButton(page)).click()
  const form = page.getByRole('dialog', { name: 'Nova transação' })
  await form.getByLabel('Pagamento', { exact: true }).selectOption('credit_card')
  await expect(form.getByLabel('Qual cartão?', { exact: true })).toHaveText(/Elo Nanquim/)
  await expect(form.locator('#transaction-credit-card option:checked')).toHaveText('Elo Nanquim')
})
