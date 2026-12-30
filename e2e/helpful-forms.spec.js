import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, newTransactionButton, prepareE2EPage } from './support'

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

test('o e-mail digitado continua ao trocar entre entrar, senha nova e criar conta', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('cfp_e2e_guest', '1'))
  await page.goto('./#/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('E-mail').fill('ana@exemplo.com')
  await page.getByRole('button', { name: 'Esqueci a senha' }).click()
  await expect(page.getByRole('heading', { name: 'Crie uma nova senha' })).toBeVisible()
  await expect(page.getByLabel('E-mail')).toHaveValue('ana@exemplo.com')
  await page.getByRole('button', { name: 'Voltar para o acesso' }).click()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByText('Falta pouco: seu nome e uma senha.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continuar com Google' })).toHaveCount(0)
})

test('investimento pede só o essencial e aponta o campo com problema', async ({ page }) => {
  await prepareE2EPage(page, '/investments')
  await page
    .getByRole('button', { name: /Novo investimento|Adicionar/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: 'Novo investimento' })
  await expect(dialog.getByLabel('Vencimento (opcional)')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(dialog.getByText('Dê um nome, como CDB ou Tesouro.')).toBeVisible()
  await expect(dialog.getByLabel('Nome')).toBeFocused()
  await dialog.getByLabel('Valor aplicado (R$)').fill('1,234')
  await dialog.getByLabel('Nome').fill('CDB')
  await expect(dialog.getByText('Não entendi o valor.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Valor de hoje, vencimento e instituição' }).click()
  await expect(dialog.getByLabel('Valor atual (R$)')).toBeFocused()
  await expectNoHorizontalOverflow(page)
})

test('valor colado que não dá para entender não entra na transação', async ({ page }) => {
  await prepareE2EPage(page, '/transactions')
  await (await newTransactionButton(page)).click()
  const amount = page.getByRole('dialog', { name: 'Nova transação' }).getByLabel(/^Valor/)
  const paste = (text) =>
    amount.evaluate((element, value) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text', value)
      element.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
    }, text)
  await paste('US$ 50')
  await expect(page.getByText('Não entendi o valor colado.')).toBeVisible()
  await expect(amount).toHaveValue('')
  await paste('R$ 50 no mercado')
  await expect(amount).toHaveValue('50,00')
  await expect(page.getByText('Não entendi o valor colado.')).toHaveCount(0)
})
