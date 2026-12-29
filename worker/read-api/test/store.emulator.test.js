// Grava no emulador com as regras reais. Fora de `npm run test:rules`, não roda.
import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, test } from 'vitest'
import { buildEntry } from '../src/entries.js'
import { createStore } from '../src/store.js'

const HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT = 'demo-cfp-money-store'
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const idToken = (claims) => {
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: PROJECT,
    sub: 'piloto',
    user_id: 'piloto',
    iat: now,
    exp: now + 3600,
    ...claims,
  }
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`
}
const store = (claims = { muse: true, admin: false }) =>
  createStore(
    { FIRESTORE_URL: `http://${HOST}`, FIREBASE_PROJECT_ID: PROJECT, PILOT_UID: 'piloto' },
    { session: async () => ({ authorization: `Bearer ${idToken(claims)}` }) },
  )
const documentUrl = (id) =>
  `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents/users/piloto/transactions/${id}`

describe.skipIf(!HOST)('gravação pelo assistente', () => {
  beforeAll(async () => {
    const response = await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}:securityRules`, {
      method: 'PUT',
      body: JSON.stringify({
        rules: {
          files: [{ name: 'firestore.rules', content: await readFile('firestore.rules', 'utf8') }],
        },
      }),
    })
    expect(response.status).toBe(200)
  })

  const input = {
    type: 'expense',
    amountCents: 1999,
    description: 'Teste',
    category: 'Alimentação',
    paymentMethod: 'pix',
  }
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

  test.each([
    ['pago hoje', {}],
    ['conta a pagar', { dueDate: day(5) }],
    ['receita', { type: 'income', category: 'Salário' }],
    ['receita a receber', { type: 'income', category: 'Salário', dueDate: day(5) }],
    ['cartão sem cadastro', { paymentMethod: 'credit_card', paymentDate: day(20) }],
    ['cartão cadastrado', { paymentMethod: 'credit_card', paymentDate: day(20), card: 'Roxo' }],
  ])('as regras aceitam: %s, uma vez só', async (_name, extra) => {
    const entry = buildEntry(
      { ...input, ...extra },
      {
        today: new Date(),
        creditCards: [{ id: 'c1', name: 'Roxo', last4: '1234', closingDay: 5, dueDay: 12 }],
        categories: [
          { id: 'food', name: 'Alimentação', type: 'expense', color: '#fff', icon: '🍕' },
          { id: 'pay', name: 'Salário', type: 'income' },
        ],
      },
    )
    const id = `muse-${crypto.randomUUID().replace(/-/g, '')}`
    expect(await store().create(id, entry)).toBe(true)
    expect(await store().create(id, { ...entry, amount: 1 })).toBe(false)

    const { fields } = await (
      await fetch(documentUrl(id), { headers: { authorization: 'Bearer owner' } })
    ).json()
    expect(fields.origin.stringValue).toBe('muse')
    expect(fields.amount.doubleValue).toBe(19.99)
    expect(fields.createdAt.timestampValue).toBeTruthy()
    expect(Boolean(fields.paidAt?.timestampValue)).toBe(entry.isPaid === true)
  })

  test('sem a marca certa, as regras recusam', async () => {
    await expect(store({ muse: false }).exists(`muse-${'0'.repeat(32)}`)).rejects.toThrow('(403)')
    await expect(store().exists('outro')).rejects.toThrow('(403)')
  })
})
