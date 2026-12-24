import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

// O build remove as dependências opcionais do jsPDF; a exportação não pode depender delas.
test('Relatórios exporta um PDF válido', async ({ page }) => {
  await prepareE2EPage(page, '/reports')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  const file = await download

  expect(file.suggestedFilename()).toMatch(/\.pdf$/)
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe('%PDF-')
})
