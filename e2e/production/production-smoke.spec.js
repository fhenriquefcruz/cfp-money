import { expect, test } from '@playwright/test'

const baseURL = new URL(process.env.PRODUCTION_BASE_URL)

function publicAsset(path) {
  return new URL(path, baseURL).href
}

test('produção pública apresenta o Meu Real, abre login e carrega PWA', async ({
  page,
  request,
}) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  const response = await page.goto('./', { waitUntil: 'domcontentloaded' })

  expect(response?.ok(), 'A página pública deve responder com sucesso.').toBe(true)
  await expect(page).toHaveTitle(/Meu Real/)
  const presentation = page.getByRole('heading', { name: /Seu dinheiro faz mais sentido/ })
  await expect(
    page.getByRole('heading', {
      name: /Seu dinheiro faz mais sentido|Entre na sua conta|Continue com clareza/,
    }),
  ).toBeVisible()
  if (await presentation.isVisible()) {
    await expect(page.getByText('Exemplo ilustrativo')).toBeVisible()
    await expect(page.getByText('R$ 300,00', { exact: true })).toHaveCount(3)
    await page.getByRole('link', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/#\/entrar$/)
  }
  // O teste também roda no PR, contra o site ainda não atualizado: o título antigo vale até lá.
  await expect(
    page.getByRole('heading', { name: /Entre na sua conta|Continue com clareza/ }),
  ).toBeVisible()
  await expect(page.getByLabel('E-mail')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Senha', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entrar no Meu Real' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible()

  expect(pageErrors, `Erros JavaScript na página pública: ${pageErrors.join(' | ')}`).toEqual([])

  const manifestResponse = await request.get(publicAsset('manifest.json'))
  expect(manifestResponse.ok(), 'manifest.json deve estar acessível em produção.').toBe(true)

  const manifest = await manifestResponse.json()
  expect(manifest.name).toContain('Meu Real')
  expect(manifest.start_url).toContain('#/dashboard')
  expect(Array.isArray(manifest.icons)).toBe(true)
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2)

  const workerResponse = await request.get(publicAsset('sw.js'))
  expect(workerResponse.ok(), 'sw.js deve estar acessível em produção.').toBe(true)

  const worker = await workerResponse.text()
  expect(worker).toContain("const SW_VERSION = 'phase20-")
  expect(worker).not.toContain('__SW_VERSION__')
  expect(worker).not.toContain('__PRECACHE_MANIFEST__')

  const metadataResponse = await request.get(publicAsset('pwa-build.json'))
  expect(metadataResponse.ok(), 'pwa-build.json deve estar acessível em produção.').toBe(true)

  const metadata = await metadataResponse.json()
  expect(metadata.version).toMatch(/^phase20-/)
  expect(metadata.precacheCount).toBeGreaterThan(0)
  expect(Array.isArray(metadata.precacheUrls)).toBe(true)
  expect(metadata.precacheUrls.length).toBe(metadata.precacheCount)
})
