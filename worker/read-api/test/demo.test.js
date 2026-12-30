import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { handleDemo } from '../src/demo.js'

const KEY = 'chave-ficticia-de-teste-com-mais-de-32-caracteres'
const env = { API_KEY_SHA256: createHash('sha256').update(KEY).digest('hex') }
const now = new Date('2026-12-10T12:00:00Z')

const get = (path, key = KEY) =>
  handleDemo(
    new Request(`https://teste.example.com${path}`, {
      headers: { authorization: `Bearer ${key}` },
    }),
    env,
    now,
  )

test('o ambiente de teste exige chave e responde só com dados inventados', async () => {
  expect((await get('/v1/accounts', `${KEY}x`)).status).toBe(401)

  const summary = await (await get('/v1/summary?month=2026-12')).json()
  expect(summary).toMatchObject({ incomeCents: 500_000, expensesCents: 179_990 })

  const payments = await (await get('/v1/payments?month=2026-12')).json()
  // "A pagar" já inclui o que passou da data; somar os dois contaria em dobro depois do dia 28.
  expect(payments.toPayCents).toBe(129_990)

  const { transactions } = await (await get('/v1/transactions?month=2026-12')).json()
  expect(transactions).toHaveLength(5)
  expect(transactions.every((item) => item.description.endsWith('(teste)'))).toBe(true)
})
