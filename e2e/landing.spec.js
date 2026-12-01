import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow } from './support'

test('apresentação explica parcelas e dá acesso a entrar ou criar conta', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cfp_e2e_guest', '1'))
  await page.goto('./#/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('heading', { name: /Seu dinheiro faz mais sentido/ })).toBeVisible()
  await expect(page.getByText('Exemplo ilustrativo')).toBeVisible()
  await expect(page.getByText('R$ 300,00', { exact: true })).toHaveCount(3)
  await expect(page.getByText('Dezembro', { exact: true })).toBeVisible()
  await expect(page.getByText('Janeiro', { exact: true })).toBeVisible()
  await expect(page.getByText('Fevereiro', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('link', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Continue com clareza.' })).toBeVisible()
  await page.getByRole('link', { name: 'Conhecer o Meu Real' }).click()
  await expect(page.getByRole('heading', { name: /Seu dinheiro faz mais sentido/ })).toBeVisible()
  await page.getByRole('link', { name: 'Criar minha conta' }).click()
  await expect(
    page.getByRole('heading', { name: 'Comece simples. Evolua com inteligência.' }),
  ).toBeVisible()
})
