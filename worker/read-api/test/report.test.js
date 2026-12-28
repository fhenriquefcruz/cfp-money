import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { handleDemo } from '../src/demo.js'

const KEY = 'chave-ficticia-de-teste-com-mais-de-32-caracteres'
const ENV = { API_KEY_SHA256: createHash('sha256').update(KEY).digest('hex') }
const get = (query, key = KEY) =>
  handleDemo(
    new Request(`https://api.example.com/v1/report.pdf?${query}`, {
      headers: { authorization: `Bearer ${key}` },
    }),
    ENV,
    new Date('2026-12-28T12:00:00Z'),
  )
const text = async (response) =>
  new TextDecoder('latin1').decode(await response.arrayBuffer()).replace(/\u00a0/g, ' ')

test('entrega o relatório do mês em PDF', async () => {
  const response = await get('month=2026-12')
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('application/pdf')
  expect(response.headers.get('content-disposition')).toBe(
    'attachment; filename="meu-real-2026-12-01-a-2026-12-31.pdf"',
  )
  expect(response.headers.get('cache-control')).toBe('no-store')
  const content = await text(response)
  for (const item of ['%PDF-1.4', 'dezembro de 2026', 'R$ 5.000,00', 'R$ 1.799,90', 'Aluguel']) {
    expect(content).toContain(item)
  }
})

test('aceita período, busca, tipo e título', async () => {
  const content = await text(
    await get('month=2026-11&until=2026-12&search=aluguel&type=expense&title=Contas%20da%20casa'),
  )
  expect(content).toContain('(Contas da casa)')
  expect(content).toContain('Busca: aluguel')
  expect(content).toContain('Aluguel')
  expect(content).not.toContain('Mercado')
  expect(content).not.toContain('Contas do per')
})

test.each([
  ['month=2026-13', 'invalid-month'],
  ['month=2026-12&until=x', 'invalid-month'],
  ['month=2026-12&until=2026-11', 'invalid-period'],
  ['month=2025-12&until=2026-12', 'invalid-period'],
  ['month=2026-12&type=toString', 'invalid-type'],
])('recusa %s', async (query, error) => {
  const response = await get(query)
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error })
})

test('sem a chave certa não gera relatório', async () => {
  expect((await get('month=2026-12', 'x'.repeat(40))).status).toBe(401)
})
