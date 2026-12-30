import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, prepareE2EPage } from './support'

test('cadastra, resgata parte e exclui um investimento fictício', async ({ page }) => {
  await prepareE2EPage(page, '/investments')
  await page.getByRole('button', { name: 'Novo investimento' }).click()
  const form = page.getByRole('dialog', { name: 'Novo investimento' })
  await form.getByLabel('Nome').fill('CDB fictício com um nome comprido para testar a quebra')
  await form.getByLabel('Valor aplicado (R$)').fill('1.000,00')
  await form.getByRole('button', { name: 'Valor de hoje, vencimento e instituição' }).click()
  await form.getByLabel('Valor atual (R$)').fill('1.100,00')
  await form.getByRole('button', { name: 'Adicionar' }).click()

  const card = page.getByRole('article', { name: /CDB fictício/ })
  await expect(card).toContainText('(+10%)')
  await card.getByRole('button', { name: /Movimentar/ }).click()
  const movement = page.getByRole('dialog', { name: /Movimentar/ })
  await movement.getByLabel('O que aconteceu?').selectOption('withdrawal')
  await movement.getByLabel('Valor do resgate (R$)').fill('550')
  await movement.getByRole('button', { name: 'Confirmar' }).click()
  await expect(movement).toBeHidden()
  await expect(card).toContainText(/R\$\s*550,00/)
  await expect(card).toContainText('(+10%)')
  await expectNoHorizontalOverflow(page)

  await card.getByRole('button', { name: /Excluir/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir', exact: true }).click()
  await expect(page.getByText('Nenhum investimento cadastrado')).toBeVisible()
})
