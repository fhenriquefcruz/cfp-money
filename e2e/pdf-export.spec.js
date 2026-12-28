import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

test('Relatórios exporta um PDF válido', async ({ page }) => {
  await prepareE2EPage(page, '/reports')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  const file = await download

  expect(file.suggestedFilename()).toMatch(/^meu-real-\d{4}-\d{2}-01-a-\d{4}-\d{2}-\d{2}\.pdf$/)
  const content = (await readFile(await file.path())).toString('latin1')
  expect(content).toMatch(/^%PDF-1\.4/)
  expect(content).toContain('Contas do per\u00edodo')
  expect(content).toContain('Compras do mercado')
})
