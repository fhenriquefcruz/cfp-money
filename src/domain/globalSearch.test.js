import { normalizeGlobalSearchText, searchGlobal } from './globalSearch'

const pages = [
  ['Dashboard', '/dashboard'],
  ['Relatórios', '/reports'],
]

test('normaliza acentos para pesquisa tolerante', () => {
  expect(normalizeGlobalSearchText('Alimentação')).toBe('alimentacao')
})

test('encontra módulos mesmo sem dados financeiros', () => {
  expect(searchGlobal({ query: 'relatorios', pages })[0]).toMatchObject({
    label: 'Relatórios',
    to: '/reports',
    kind: 'page',
  })
})

test('encontra transação e abre a busca interna sem limitar ao mês atual', () => {
  const [result] = searchGlobal({
    query: 'odontologica',
    pages,
    transactions: [
      {
        id: 'tx-1',
        date: '2026-02-10',
        description: 'Consulta odontológica',
        categoryName: 'Saúde',
        amount: 180,
      },
    ],
  })

  expect(result).toMatchObject({
    id: 'transaction:tx-1',
    label: 'Consulta odontológica',
    kind: 'transaction',
  })
  expect(decodeURIComponent(result.to)).toContain('search=Consulta odontológica')
  expect(result.to).toContain('scope=all')
})

test('encontra categorias, metas e cartões inclusive com termos separados', () => {
  const data = {
    pages,
    categories: [{ id: 'food', name: 'Alimentação' }],
    goals: [{ id: 'car', name: 'Entrada do carro' }],
    creditCards: [{ id: 'nubank', name: 'Nubank', last4: '4582' }],
  }

  expect(searchGlobal({ ...data, query: 'alimentacao' })[0]).toMatchObject({
    to: '/categories',
    kind: 'category',
  })
  expect(searchGlobal({ ...data, query: 'entrada carro' })[0]).toMatchObject({
    to: '/goals',
    kind: 'goal',
  })
  expect(searchGlobal({ ...data, query: '4582' })[0]).toMatchObject({
    to: '/transactions?view=cards&card=nubank',
    kind: 'card',
    context: 'Cartão Final 4582',
  })
})

test('admin depende das páginas autorizadas recebidas do shell', () => {
  expect(searchGlobal({ query: 'admin', pages })).toEqual([])
  expect(searchGlobal({ query: 'admin', pages: [...pages, ['Admin', '/admin']] })[0]?.to).toBe(
    '/admin',
  )
})

test('consulta vazia retorna somente atalhos de navegação', () => {
  const results = searchGlobal({
    pages,
    transactions: [{ id: 't1', description: 'Mercado' }],
  })

  expect(results.map((item) => item.to)).toEqual(['/dashboard', '/reports'])
})

test('prioriza correspondência exata antes de correspondência parcial', () => {
  const results = searchGlobal({
    query: 'mercado',
    transactions: [
      { id: '1', description: 'Supermercado Central' },
      { id: '2', description: 'Mercado' },
    ],
  })

  expect(results[0].label).toBe('Mercado')
})

test('encontra telas pelo nome que a pessoa usa', () => {
  const nav = [
    ['Transações', '/transactions'],
    ['Reservas', '/savings'],
    ['Cartões e faturas', '/transactions?view=cards'],
  ]
  const first = (query) => searchGlobal({ query, pages: nav })[0]?.label

  expect(first('lançamento')).toBe('Transações')
  expect(first('poupança')).toBe('Reservas')
  expect(first('fatura')).toBe('Cartões e faturas')
})

test('encontra contas ativas pelo nome ou tipo e ignora arquivadas', () => {
  const accounts = [
    { id: 'a', name: 'Reserva XP', type: 'broker' },
    { id: 'b', name: 'XP antiga', type: 'broker', archived: true },
  ]

  expect(searchGlobal({ query: 'xp', accounts })).toEqual([
    expect.objectContaining({ to: '/accounts', context: 'Conta · Corretora' }),
  ])
  expect(searchGlobal({ query: 'corretora', accounts })).toHaveLength(1)
})

test('reúne parcelas de mesmo nome em uma linha com o período', () => {
  const transactions = [1, 2, 3].map((month) => ({
    id: `p${month}`,
    description: 'Bike',
    type: 'expense',
    amount: 40,
    date: `2027-0${month}-12`,
  }))

  expect(searchGlobal({ query: 'bike', transactions })).toEqual([
    expect.objectContaining({
      label: 'Bike',
      context: '3 lançamentos · 12/01/2027 a 12/03/2027',
    }),
  ])
})

test('encontra lançamento por valor e mostra tipo, data e valor', () => {
  const [result] = searchGlobal({
    query: 'R$ 40,55',
    transactions: [
      { id: '1', description: 'Mercado', type: 'expense', amount: 40.55, date: '2026-12-02' },
      { id: '2', description: 'Padaria', type: 'expense', amount: 12, date: '2026-12-02' },
    ],
  })

  expect(result.label).toBe('Mercado')
  expect(result.context.replace(/\s/g, ' ')).toBe('Despesa · 02/12/2026 · R$ 40,55')
})
