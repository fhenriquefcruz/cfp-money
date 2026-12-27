import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

test('Money registra compra no cartão de outra pessoa pelo dia do pagamento', async ({ page }) => {
  await prepareE2EPage(page, '/money')
  const message = page.getByRole('textbox').last()
  await message.fill('Comprei 250 no cartão da Ana em alimentação, vou pagar dia 15 do mês que vem')
  await message.press('Enter')

  await expect(page.getByLabel('Qual cartão?')).toHaveValue('')
  await expect(page.getByLabel('De quem é o cartão? (opcional)')).toHaveValue('Cartão da Ana')
  await expect(page.getByLabel('Quando você vai pagar?', { exact: true })).toHaveValue(/-15$/)
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByText(/no cartão da Ana\. Primeiro pagamento em 15\//)).toBeVisible()
})
