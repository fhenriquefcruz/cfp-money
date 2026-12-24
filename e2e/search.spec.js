import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

test('busca da lista ignora acentos e a ordem das palavras', async ({ page }) => {
  await prepareE2EPage(page, '/transactions?scope=all')
  const search = page.getByPlaceholder('Buscar transação...')
  const count = page.getByText(/lançamentos? encontrados?/).first()

  await search.fill('valor inexistente 987654')
  await expect(count).toContainText('0 lançamentos')
  await search.fill('extensa ODONTOLOGICA')
  await expect(count).toContainText('1 lançamento encontrado')
})

test('busca global leva da palavra do dia a dia à tela certa', async ({ page }) => {
  await prepareE2EPage(page, '/dashboard')
  await page.keyboard.press('Control+k')
  const search = page.getByLabel('Pesquisar')

  await search.fill('odontologica')
  await expect(page.getByRole('option', { name: /Consulta odontológica.*Despesa/ })).toBeVisible()
  await search.fill('poupança')
  await page.getByRole('option', { name: 'Reservas' }).click()
  await expect(page.getByRole('heading', { name: 'Reservas', exact: true })).toBeVisible()
})
