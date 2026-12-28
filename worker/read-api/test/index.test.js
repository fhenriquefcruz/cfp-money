import { createHash } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { handleRequest } from '../src/index.js'

const KEY = 'chave-ficticia-de-teste-com-mais-de-32-caracteres'
const ENV = {
  FIREBASE_PROJECT_ID: 'demo',
  GOOGLE_CLIENT_EMAIL: 'a@example.com',
  GOOGLE_PRIVATE_KEY: 'fake',
  PILOT_UID: 'piloto',
  API_KEY_SHA256: createHash('sha256').update(KEY).digest('hex'),
}
const DATA = {
  'users/piloto/transactions': [
    { id: 'a', type: 'income', amount: 1000.1, date: '2026-12-01', description: 'Salário' },
    {
      id: 'b',
      type: 'expense',
      amount: 40.55,
      date: '2026-11-20',
      dueDate: '2026-12-12',
      isInstallment: true,
      description: 'Bike',
      categoryName: 'Lazer',
      notes: 'segredo',
      paymentAudit: [{}],
      isPaid: true,
      accountId: 'conta',
    },
    {
      id: 'c',
      type: 'expense',
      isSavings: true,
      savingsMovement: 'withdrawal',
      amount: 10,
      date: '2026-12-02',
    },
    { id: 'd', type: 'expense', amount: 99, date: '2026-12-03', paymentStatus: 'cancelled' },
    { id: 'e', type: 'expense', amount: 5, date: '2027-01-01' },
  ],
  'users/piloto/accounts': [
    { id: 'conta', name: 'Banco', type: 'bank', initialBalanceCents: 10_000, institution: 'X' },
    { id: 'velha', name: 'Antiga', type: 'bank', initialBalanceCents: 1, archived: true },
  ],
}

async function call(path, { key = KEY, method = 'GET', env = ENV, list } = {}) {
  const reader = list || vi.fn(async (_env, name) => DATA[name])
  const response = await handleRequest(
    new Request(`https://api.example.com${path}`, {
      method,
      headers: key ? { authorization: `Bearer ${key}` } : {},
    }),
    env,
    reader,
  )
  return { status: response.status, body: await response.json(), reader, response }
}

test('sem a chave certa nada é lido, e a resposta não revela os endereços', async () => {
  for (const key of ['', 'curta', `${KEY}x`, KEY.toUpperCase()]) {
    for (const path of ['/v1/summary?month=2026-12', '/inexistente']) {
      const { status, body, reader } = await call(path, { key })
      expect([status, body]).toEqual([401, { error: 'unauthorized' }])
      expect(reader).not.toHaveBeenCalled()
    }
  }
})

test('só aceita leitura', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    expect((await call('/v1/accounts', { method })).status).toBe(405)
  }
})

test('configuração incompleta desliga a API', async () => {
  for (const change of [{ PILOT_UID: '' }, { PILOT_UID: 'a/b' }, { API_KEY_SHA256: 'x' }]) {
    const env = { ...ENV, ...change }
    expect((await call('/health', { env, key: '' })).status).toBe(503)
    expect((await call('/v1/accounts', { env })).status).toBe(503)
  }
  expect((await call('/health', { key: '' })).body).toEqual({ ok: true })
})

test('resumo usa o mês da parcela e ignora cancelados', async () => {
  const { body, response } = await call('/v1/summary?month=2026-12')
  expect(body).toEqual({
    month: '2026-12',
    currency: 'BRL',
    incomeCents: 100_010,
    expensesCents: 4_055,
    savingsCents: -1_000,
    resultCents: 95_955,
    count: 3,
  })
  expect(response.headers.get('cache-control')).toBe('no-store')
})

test('lista só os campos previstos, da data mais recente para a mais antiga', async () => {
  const { body } = await call('/v1/transactions?month=2026-12&limit=1')
  expect(body.total).toBe(3)
  expect(body.transactions).toEqual([
    {
      id: 'b',
      date: '2026-12-12',
      type: 'expense',
      description: 'Bike',
      category: 'Lazer',
      amountCents: 4_055,
      payment: 'confirmed',
    },
  ])
})

test('contas ativas com o mesmo saldo registrado das telas', async () => {
  expect((await call('/v1/accounts')).body.accounts).toEqual([
    { id: 'conta', name: 'Banco', type: 'bank', registeredBalanceCents: 5_945 },
  ])
})

test('recusa parâmetros inválidos antes de ler', async () => {
  for (const path of [
    '/v1/summary',
    '/v1/summary?month=2026-13',
    '/v1/transactions?month=2026-12&limit=0',
    '/v1/transactions?month=2026-12&limit=201',
  ]) {
    const { status, reader } = await call(path)
    expect(status).toBe(400)
    expect(reader).not.toHaveBeenCalled()
  }
  expect((await call('/v1/outra')).status).toBe(404)
  expect((await call('/toString')).status).toBe(404)
})

test('falha do banco não vaza detalhes, nem no log', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const list = async () => {
    throw new Error('Firestore LIST users/piloto falhou')
  }
  expect(await call('/v1/accounts', { list })).toMatchObject({
    status: 502,
    body: { error: 'upstream-error' },
  })
  expect(JSON.stringify(log.mock.calls)).not.toContain('piloto')
  log.mockRestore()
})

test('recusa calcular com a lista cortada', async () => {
  const list = async (_env, _name, { limit }) => Array(limit).fill(DATA['users/piloto/accounts'][0])
  expect(await call('/v1/accounts', { list })).toMatchObject({
    status: 422,
    body: { error: 'too-many-records' },
  })
})

test('acima do limite de requisições nada é lido', async () => {
  const LIMITER = { limit: vi.fn(async () => ({ success: false })) }
  const { status, reader } = await call('/v1/accounts', { env: { ...ENV, LIMITER } })
  expect(status).toBe(429)
  expect(reader).not.toHaveBeenCalled()
})
