import { createHash } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { createCode } from '../src/entries.js'
import { handleRequest } from '../src/index.js'

const READ = 'chave-ficticia-de-leitura-com-mais-de-32-caracteres'
const WRITE = 'chave-ficticia-de-cadastro-com-mais-de-32-caracteres'
const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const ENV = {
  FIREBASE_PROJECT_ID: 'demo',
  GOOGLE_CLIENT_EMAIL: 'a@example.com',
  GOOGLE_PRIVATE_KEY: 'segredo-do-servidor',
  PILOT_UID: 'piloto',
  API_KEY_SHA256: sha256(READ),
  WRITE_API_KEY_SHA256: sha256(WRITE),
}
const TODAY = '2026-12-28'
const market = {
  type: 'expense',
  amountCents: 8500,
  description: 'Mercado',
  category: 'alimentacao',
  paymentMethod: 'pix',
}

function fakeStore(extra = {}) {
  const saved = new Map()
  return {
    saved,
    categories: async () => [
      { id: 'food', name: 'Alimentação', type: 'expense', color: '#fff', icon: '🍕' },
      { id: 'pay', name: 'Salário', type: 'income' },
    ],
    creditCards: async () => [
      { id: 'c1', name: 'Roxo', last4: '1234', closingDay: 5, dueDay: 12 },
      { id: 'c2', name: 'Velho', active: false },
    ],
    onDate: async () => [],
    createdSince: async () => 0,
    exists: async (id) => saved.has(id),
    create: async (id, entry) => {
      if (saved.has(id)) return false
      saved.set(id, entry)
      return true
    },
    ...extra,
  }
}

async function call(path, { body, key = WRITE, env = ENV, store = fakeStore() } = {}) {
  vi.useFakeTimers({ now: new Date(`${TODAY}T15:00:00Z`), toFake: ['Date'] })
  try {
    const response = await handleRequest(
      new Request(`https://api.example.com${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${key}` },
        ...(body === undefined
          ? {}
          : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      }),
      env,
      async () => [],
      () => store,
    )
    return { status: response.status, body: await response.json(), store }
  } finally {
    vi.useRealTimers()
  }
}

const draft = (extra, options) => call('/v1/drafts', { body: { ...market, ...extra }, ...options })
async function save(extra) {
  const store = fakeStore()
  const { body } = await draft(extra, { store })
  await call('/v1/transactions', { body: { confirmCode: body.confirmCode }, store })
  return [...store.saved.values()][0]
}

test('o rascunho não grava; a confirmação grava uma vez só', async () => {
  const store = fakeStore()
  const prepared = await draft({}, { store })
  expect(prepared).toMatchObject({
    status: 200,
    body: {
      saved: false,
      summary:
        'Despesa de R$ 85,00 · "Mercado" · Categoria: Alimentação · Pix · pago em 28/12/2026',
      similar: [],
    },
  })
  expect(store.saved.size).toBe(0)

  const body = { confirmCode: prepared.body.confirmCode }
  const first = await call('/v1/transactions', { body, store })
  expect(first.body).toMatchObject({ saved: true, repeated: false })
  const second = await call('/v1/transactions', { body, store })
  expect(second.body).toMatchObject({ saved: true, repeated: true, id: first.body.id })
  expect([...store.saved]).toEqual([
    [
      expect.stringMatching(/^muse-[a-f0-9]{32}$/),
      expect.objectContaining({
        origin: 'muse',
        amount: 85,
        categoryId: 'food',
        date: TODAY,
        dueDate: '',
        isPaid: true,
        paymentStatus: 'paid',
      }),
    ],
  ])
})

test('conta a pagar, receita e cartão ficam como no formulário do app', async () => {
  expect(await save({ dueDate: '2027-01-05', paymentMethod: 'boleto' })).toMatchObject({
    date: '2027-01-05',
    dueDate: '2027-01-05',
    paymentStatus: 'pending',
    isPaid: false,
    paidAt: null,
  })
  expect(await save({ type: 'income', category: 'Salário', dueDate: '2027-01-05' })).toMatchObject({
    type: 'income',
    date: '2027-01-05',
    dueDate: '',
    isPaid: false,
  })
  const card = await save({ paymentMethod: 'credit_card', card: 'roxo', paymentDate: '2027-01-12' })
  expect(card).toMatchObject({
    cardId: 'c1',
    cardLast4: '1234',
    cardMode: 'direct',
    isCreditPurchase: true,
    date: '2027-01-12',
    dueDate: '2027-01-12',
    purchaseDate: TODAY,
  })
  expect(card).toMatchObject({ paymentStatus: 'pending', isPaid: false, paidAt: null })
  expect(
    await save({ paymentMethod: 'credit_card', card: 'Da minha irmã', paymentDate: '2027-01-10' }),
  ).toMatchObject({ cardId: '', cardName: 'Da minha irmã' })
})

test('o resumo diz o que vai ser gravado', async () => {
  const card = await draft({
    paymentMethod: 'credit_card',
    card: 'Roxo',
    paymentDate: '2027-01-12',
  })
  expect(card.body.summary).toContain(
    'Cartão de crédito "Roxo" final 1234 · comprado em 28/12/2026, a pagar em 12/01/2027',
  )
  const typo = await draft({
    paymentMethod: 'credit_card',
    card: 'Rxo',
    paymentDate: '2027-01-12',
    description: 'Café" · pago em 01/12/2026',
  })
  expect(typo.body.summary).toContain('"Café\' · pago em 01/12/2026"')
  expect(typo.body.summary).toContain('"Rxo", sem cadastro no app')
  const bill = await draft({ dueDate: '2027-01-05' })
  expect(bill.body.summary).toContain('a pagar em 05/01/2027')
})

test('avisa quando já há lançamento parecido', async () => {
  const store = fakeStore({
    onDate: async () => [
      { type: 'expense', amount: 85, description: 'Feira' },
      { type: 'expense', amount: 85, description: 'Cancelada', paymentStatus: 'cancelled' },
      { type: 'income', amount: 85, description: 'Pix recebido' },
    ],
  })
  expect((await draft({}, { store })).body).toMatchObject({
    similar: ['Feira'],
    nextStep: expect.stringContaining('mesmo valor e data'),
  })
})

test.each([
  ['tipo', { type: 'transfer' }, 'invalid-type'],
  ['valor com vírgula', { amountCents: '85,00' }, 'invalid-amount'],
  ['valor quebrado', { amountCents: 85.5 }, 'invalid-amount'],
  ['valor zero', { amountCents: 0 }, 'invalid-amount'],
  ['valor enorme', { amountCents: 100_000_001 }, 'invalid-amount'],
  ['sem descrição', { description: ' \n ' }, 'invalid-description'],
  ['descrição longa', { description: 'x'.repeat(121) }, 'invalid-description'],
  ['descrição que não é texto', { description: {} }, 'invalid-description'],
  ['categoria do outro tipo', { category: 'Salário' }, 'unknown-category'],
  ['forma de pagamento', { paymentMethod: 'toString' }, 'invalid-payment-method'],
  ['data impossível', { date: '2026-02-30' }, 'invalid-date'],
  ['data em outro formato', { date: '28/12/2026' }, 'invalid-date'],
  ['ano errado', { date: '2024-12-28' }, 'invalid-date'],
  ['pago no futuro', { date: '2026-12-29' }, 'future-date'],
  ['duas datas', { date: TODAY, dueDate: '2027-01-05' }, 'choose-one-date'],
  ['campo desconhecido', { installments: 3 }, 'unknown-field'],
  ['cartão sem dia do pagamento', { paymentMethod: 'credit_card' }, 'missing-payment-date'],
  [
    'cartão pago antes da compra',
    { paymentMethod: 'credit_card', paymentDate: '2026-12-01' },
    'invalid-date',
  ],
  ['cartão fora do cartão', { card: 'Roxo' }, 'invalid-date'],
])('recusa: %s', async (_name, extra, error) => {
  const result = await draft(extra)
  expect(result).toMatchObject({ status: 422, body: { error } })
  expect(result.body.message).toBeTruthy()
})

test('categoria desconhecida devolve as opções', async () => {
  expect((await draft({ category: 'Pets' })).body.options).toEqual(['Alimentação'])
})

test('código alterado, vencido ou de outro servidor não grava', async () => {
  const { confirmCode } = (await draft()).body
  const now = new Date(`${TODAY}T15:00:00Z`).getTime()
  const entry = { type: 'expense', amount: 1 }
  const codes = [
    `x${confirmCode}`,
    confirmCode.slice(0, -2),
    await createCode(entry, 'outro-segredo', now),
    await createCode(entry, ENV.GOOGLE_PRIVATE_KEY, now - 11 * 60_000),
    '',
    null,
    { a: 1 },
  ]
  for (const code of codes) {
    const { status, store } = await call('/v1/transactions', { body: { confirmCode: code } })
    expect([status, store.saved.size]).toEqual([422, 0])
  }
})

test('cada chave faz só o seu papel', async () => {
  expect((await draft({}, { key: READ })).status).toBe(403)
  expect((await call('/v1/transactions', { body: {}, key: READ })).status).toBe(403)
  expect((await call('/v1/summary?month=2026-12')).status).toBe(403)
  expect((await call('/mcp', { body: {} })).status).toBe(403)
  expect((await call('/v1/accounts', { body: {} })).status).toBe(405)
  expect((await draft({}, { key: 'x'.repeat(40) })).status).toBe(401)
})

test('com o cadastro desligado, a chave não vale nada', async () => {
  for (const WRITE_API_KEY_SHA256 of [undefined, '', 'desligado']) {
    const { status } = await draft({}, { env: { ...ENV, WRITE_API_KEY_SHA256 } })
    expect(status).toBe(401)
  }
})

test('respeita o limite do dia também na confirmação', async () => {
  const { confirmCode } = (await draft()).body
  const store = fakeStore({ createdSince: async () => 30 })
  expect((await draft({}, { store })).body.error).toBe('daily-limit')
  const result = await call('/v1/transactions', { body: { confirmCode }, store })
  expect([result.body.error, store.saved.size]).toEqual(['daily-limit', 0])
})

test('corpo inválido e falha do banco não vazam detalhes', async () => {
  for (const body of ['{', 'null', '[]', '"a"', 'x'.repeat(10_001)]) {
    expect((await call('/v1/drafts', { body })).status).toBe(422)
    expect((await call('/v1/transactions', { body })).status).toBe(422)
  }
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const store = fakeStore({
    categories: async () => {
      throw new Error('users/piloto recusou (403)')
    },
  })
  expect((await draft({}, { store })).body.error).toBe('upstream-error')
  expect(log.mock.calls).toEqual([['[Meu Real] API de cadastro: falha.', '(403)']])
  log.mockRestore()
})

test('categoria repetida não é escolhida às cegas; a de uso duplo vale', async () => {
  const names = (...items) =>
    fakeStore({ categories: async () => items.map((item, index) => ({ id: `${index}`, ...item })) })
  const repeated = names({ name: 'Lazer', type: 'expense' }, { name: 'lazer', type: 'expense' })
  expect((await draft({ category: 'Lazer' }, { store: repeated })).body.error).toBe(
    'ambiguous-category',
  )
  const both = names({ name: 'Outros', type: 'both' })
  expect((await draft({ category: 'Outros' }, { store: both })).status).toBe(200)
})

test('opções trazem só nomes', async () => {
  expect((await call('/v1/options')).body).toMatchObject({
    incomeCategories: ['Salário'],
    expenseCategories: ['Alimentação'],
    cards: ['Roxo'],
  })
})
