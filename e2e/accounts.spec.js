import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, prepareE2EPage } from './support'

test('cadastro, edição e arquivamento de uma conta fictícia no modo E2E', async ({ page }) => {
  await prepareE2EPage(page, '/dashboard')
  const more = page.getByRole('button', { name: 'Mais', exact: true })
  let link
  if (await more.isVisible()) {
    await more.focus()
    await expect(more).toBeFocused()
    await more.press('Enter')
    const drawer = page.getByRole('dialog', { name: 'Mais opções de navegação' })
    await expect(drawer).toBeVisible()
    await expect(drawer.locator(':focus')).toHaveCount(1)
    link = drawer.getByRole('link', { name: 'Contas', exact: true })
  } else {
    link = page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', {
      name: 'Contas',
      exact: true,
    })
  }
  await link.focus()
  await expect(link).toBeFocused()
  await link.press('Enter')
  await expect(page).toHaveURL(/#\/accounts$/)
  await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible()
  await expect(page.getByText(/não é uma consulta bancária em tempo real/i)).toBeVisible()
  const opener = page.getByRole('button', { name: 'Nova conta', exact: true })
  await opener.focus()
  await expect(opener).toBeFocused()
  await opener.press('Enter')
  const create = page.getByRole('dialog', { name: 'Nova conta' })
  await expect(create).toBeVisible()
  // A janela recebe o foco logo depois de abrir; agir antes disso torna o teste instável.
  await expect(create.locator(':focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(create).toBeHidden()
  await expect(opener).toBeFocused()
  await opener.press('Enter')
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

test('vincula e desvincula despesa fictícia confirmada', async ({ page }) => {
  await prepareE2EPage(page, '/accounts')
  await page.getByRole('button', { name: 'Nova conta', exact: true }).click()
  const create = page.getByRole('dialog', { name: 'Nova conta' })
  await create.getByLabel('Nome da conta').fill('Conta vínculo E2E')
  await create.getByLabel('Tipo de conta').selectOption('cash')
  await create.getByLabel('Saldo inicial (R$)').fill('100,00')
  await create.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('article', { name: 'Conta Conta vínculo E2E' })).toBeVisible()
  await page.evaluate(() => {
    location.hash = '/transactions'
  })
  const mobile = page.getByRole('button', { name: 'Adicionar nova transação' })
  const desktop = page.getByRole('button', { name: 'Nova transação', exact: true })
  await expect(mobile.or(desktop).first()).toBeVisible()
  await ((await mobile.isVisible()) ? mobile : desktop).click()
  const dialog = page.getByRole('dialog', { name: 'Nova transação' })
  await dialog.getByLabel(/Valor/).fill('1000')
  await dialog.getByRole('button', { name: /Alimentação/ }).click()
  await dialog.getByLabel('Descrição', { exact: false }).fill('Vínculo fictício E2E')
  await dialog.getByLabel('Conta vinculada (opcional)').selectOption({ label: 'Conta vínculo E2E' })
  await dialog.getByLabel('Confirmação de realização').selectOption('confirmed')
  await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await page.evaluate(() => {
    location.hash = '/accounts'
  })
  await expect(page.getByRole('article', { name: 'Conta Conta vínculo E2E' })).toContainText(
    '90,00',
  )
  await page.evaluate(() => {
    location.hash = '/transactions'
  })
  await page.getByRole('button', { name: 'Editar transação Vínculo fictício E2E' }).click()
  await page.getByLabel('Conta vinculada (opcional)').selectOption('')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await page.evaluate(() => {
    location.hash = '/accounts'
  })
  await expect(
    page.getByRole('article', { name: 'Conta Conta vínculo E2E' }).getByText(/100,00/),
  ).toHaveCount(2)
})
