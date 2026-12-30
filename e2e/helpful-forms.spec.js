import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, prepareE2EPage } from './support'

test('criar conta confere cada campo na hora e não escorrega para o lado', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cfp_e2e_guest', '1'))
  await page.goto('./#/login', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0)

  await page.getByLabel('E-mail').fill('ana@gmial.com')
  await page.getByRole('heading', { name: 'Crie sua conta' }).click()
  await page.getByRole('button', { name: 'Você quis dizer ana@gmail.com?' }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByLabel('Como podemos chamar você?')).toBeFocused()
  await page.getByLabel('Senha', { exact: true }).fill('1234')
  await expect(page.getByText('Faltam 2 caracteres.')).toBeVisible()

  await expectNoHorizontalOverflow(page)
  const card = await page.locator('.login-auth-surface').boundingBox()
  expect(card.x).toBeGreaterThanOrEqual(0)
})

test('valor digitado de qualquer jeito é lido e mostrado em reais', async ({ page }) => {
  await prepareE2EPage(page, '/goals')
  await page
    .getByRole('button', { name: /Nova meta/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: 'Nova meta' })
  await dialog.getByRole('button', { name: 'Criar meta' }).click()
  await expect(dialog.getByText('Dê um nome à meta.')).toBeVisible()
  await expect(dialog.getByLabel('Nome da meta')).toBeFocused()

  await dialog.getByLabel('Nome da meta').fill('Reforma')
  const amount = dialog.getByLabel('Quanto você quer juntar? (R$)')
  await amount.fill('R$ 12 mil')
  await amount.blur()
  await expect(amount).toHaveValue('12.000,00')
  await dialog.getByRole('button', { name: 'Criar meta' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.goals-card-grid').getByText('Reforma')).toBeVisible()
})
