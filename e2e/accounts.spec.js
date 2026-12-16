import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, prepareE2EPage } from './support'

test('cadastro, edição e arquivamento de uma conta fictícia no modo E2E', async ({ page }) => {
  await prepareE2EPage(page, '/accounts')
  await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible()
  await expect(page.getByText(/não é uma consulta bancária em tempo real/i)).toBeVisible()
  await page.getByRole('button', { name: 'Nova conta' }).click()
  const create = page.getByRole('dialog', { name: 'Nova conta' })
  await create.getByLabel('Nome da conta').fill('Corretora exemplo E2E')
  await create.getByLabel('Tipo de conta').selectOption('broker')
  await create.getByLabel('Instituição').fill('Instituição fictícia')
  await create.getByLabel('Saldo inicial (R$)').fill('125,37')
  await create.getByRole('button', { name: 'Criar conta' }).click()
  const row = page.getByRole('article', { name: 'Conta Corretora exemplo E2E' })
  await expect(row).toContainText(/125,37/)
  await row.getByRole('button', { name: 'Editar Corretora exemplo E2E' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar conta' })
  await edit.getByLabel('Nome da conta').fill('Corretora editada E2E')
  await edit.getByRole('button', { name: 'Salvar alterações' }).click()
  await page.getByRole('button', { name: 'Arquivar Corretora editada E2E' }).click()
  await page
    .getByRole('dialog', { name: 'Arquivar conta' })
    .getByRole('button', { name: 'Confirmar arquivamento' })
    .click()
  await expect(
    page
      .getByRole('region', { name: 'Contas arquivadas' })
      .getByRole('article', { name: 'Conta Corretora editada E2E' }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})
