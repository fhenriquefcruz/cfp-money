import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

test('o relatório vai de um mês até outro, de qualquer ano', async ({ page }) => {
  await prepareE2EPage(page, '/reports')
  const from = page.getByRole('button', { name: /^Primeiro mês do relatório/ })
  const to = page.getByRole('button', { name: /^Último mês do relatório/ })
  await expect(page.getByRole('button', { name: 'Este mês' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  const year = new Date().getFullYear()
  await from.click()
  const picker = page.getByRole('dialog', { name: 'Primeiro mês do relatório' })
  await picker.getByRole('button', { name: 'Ano anterior' }).click()
  await picker.getByRole('button', { name: 'Janeiro' }).click()
  await expect(from).toHaveAccessibleName(`Primeiro mês do relatório: Janeiro de ${year - 1}`)

  // Um fim antes do começo puxa o começo junto, sem incluir meses que ninguém pediu.
  await to.click()
  const last = page.getByRole('dialog', { name: 'Último mês do relatório' })
  for (let step = 0; step < 2; step += 1) {
    await last.getByRole('button', { name: 'Ano anterior' }).click()
  }
  await last.getByRole('button', { name: 'Dezembro' }).click()
  await expect(from).toHaveAccessibleName(`Primeiro mês do relatório: Dezembro de ${year - 2}`)
  await expect(to).toHaveAccessibleName(`Último mês do relatório: Dezembro de ${year - 2}`)

  // O período e a aba ficam no endereço e sobrevivem a recarregar.
  await page.getByRole('button', { name: 'Últimos 12 meses' }).click()
  await page.getByRole('button', { name: 'Poupança', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Últimos 12 meses' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('Taxa de poupança, 12 meses')).toBeVisible()
  await expect(page).toHaveURL(/tab=savings/)
})
