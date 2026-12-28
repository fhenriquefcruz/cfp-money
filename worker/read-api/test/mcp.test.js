import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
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
  transactions: [
    { id: 'a', type: 'income', amount: 1000, date: '2026-12-05', description: 'Salário' },
    {
      id: 'b',
      type: 'expense',
      amount: 300,
      date: '2026-12-10',
      description: 'Mercado',
      categoryId: 'alimentacao',
      notes: 'segredo',
      paymentStatus: 'paid',
      isPaid: true,
    },
    {
      id: 'c',
      type: 'expense',
      amount: 100.5,
      date: '2026-12-31',
      dueDate: '2026-12-31',
      description: 'Luz',
      categoryName: 'Casa',
      paymentStatus: 'pending',
      isPaid: false,
    },
    { id: 'd', type: 'expense', amount: 7, date: '2027-01-01', description: 'Ano novo' },
  ],
  categories: [{ id: 'alimentacao', name: 'Alimentação', type: 'expense' }],
  accounts: [{ id: 'x', name: 'Banco', type: 'bank', initialBalanceCents: 10_000 }],
  creditCards: [],
  invoiceEvents: [],
}
const META = 'io.modelcontextprotocol/'

beforeEach(() => {
  vi.useFakeTimers()
  // 1h de 1º de janeiro em UTC ainda é 31 de dezembro no Brasil.
  vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
})
afterEach(() => vi.useRealTimers())

async function post(body, { headers = {}, key = KEY, method = 'POST' } = {}) {
  const list = vi.fn(async (_env, path) => DATA[path.split('/')[2]])
  const response = await handleRequest(
    new Request('https://api.example.com/mcp', {
      method,
      headers: { ...(key && { authorization: `Bearer ${key}` }), ...headers },
      ...(method === 'POST' && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    ENV,
    list,
  )
  const text = await response.text()
  return { status: response.status, body: text && JSON.parse(text), list }
}

const legacy = (method, params) => post({ jsonrpc: '2.0', id: 1, method, params })
const modern = (method, params = {}, headers = {}) =>
  post(
    {
      jsonrpc: '2.0',
      id: 1,
      method,
      params: {
        ...params,
        _meta: { [`${META}protocolVersion`]: '2026-07-28', [`${META}clientCapabilities`]: {} },
      },
    },
    {
      headers: {
        'mcp-protocol-version': '2026-07-28',
        'mcp-method': method,
        ...(params.name && { 'mcp-name': params.name }),
        ...headers,
      },
    },
  )
const use = async (name, args) => {
  const { body } = await legacy('tools/call', { name, arguments: args })
  const [{ text }] = body.result.content
  return body.result.isError ? text : JSON.parse(text)
}

test('sem chave, por GET ou vindo de uma página da web, nada é lido', async () => {
  const call = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'resumo_do_mes' } }
  for (const [options, status] of [
    [{ key: '' }, 401],
    [{ key: `${KEY}x` }, 401],
    [{ method: 'GET' }, 405],
    [{ headers: { origin: 'https://exemplo.com' } }, 403],
  ]) {
    const result = await post(call, options)
    expect(result.status).toBe(status)
    expect(result.list).not.toHaveBeenCalled()
  }
})

test('atende assistentes da versão anterior do protocolo', async () => {
  const { body } = await legacy('initialize', { protocolVersion: '2025-06-18' })
  expect(body.result.protocolVersion).toBe('2025-06-18')
  expect((await legacy('initialize', { protocolVersion: '1999-01-01' })).body.result).toMatchObject(
    { protocolVersion: '2025-11-25', serverInfo: { name: 'meu-real' } },
  )
  expect(await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).toMatchObject({
    status: 202,
    body: '',
  })
  expect((await legacy('ping')).body.result).toEqual({})
})

test('atende a versão atual, sem sessão', async () => {
  const { body } = await modern('server/discover')
  expect(body.result).toMatchObject({ resultType: 'complete', capabilities: { tools: {} } })
  expect(body.result.supportedVersions).toContain('2026-07-28')

  const call = await modern('tools/call', { name: 'resumo_do_mes', arguments: {} })
  expect(call.status).toBe(200)
  expect(call.body.result.resultType).toBe('complete')

  const mismatch = await modern(
    'tools/call',
    { name: 'resumo_do_mes' },
    { 'mcp-name': 'lancamentos' },
  )
  expect([mismatch.status, mismatch.body.error.code]).toEqual([400, -32020])
  const unknown = await modern('resources/list')
  expect([unknown.status, unknown.body.error.code]).toEqual([404, -32601])
  const future = await post(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: { _meta: { [`${META}protocolVersion`]: '2030-01-01' } },
    },
    { headers: { 'mcp-protocol-version': '2030-01-01' } },
  )
  expect([future.status, future.body.error.code]).toEqual([400, -32022])
})

test('todas as consultas são só de leitura', async () => {
  const { tools } = (await legacy('tools/list')).body.result
  expect(tools.map(({ name }) => name)).toEqual([
    'resumo_do_mes',
    'contas_a_pagar',
    'gastos_por_categoria',
    'lancamentos',
    'saldo_das_contas',
  ])
  expect(tools.every(({ annotations }) => annotations.readOnlyHint)).toBe(true)
})

test('sem mês, vale o mês atual no Brasil, e os valores vêm em reais', async () => {
  expect(await use('resumo_do_mes')).toEqual({
    mes: '2026-12',
    receitas: 'R$ 1.000,00',
    despesas: 'R$ 400,50',
    guardado: 'R$ 0,00',
    resultado: 'R$ 599,50',
    lancamentos: 3,
  })
  expect(await use('contas_a_pagar')).toMatchObject({
    total: 'R$ 400,50',
    pago: 'R$ 300,00',
    a_pagar: 'R$ 100,50',
    em_atraso: 'R$ 0,00',
    vence_em_7_dias: 'R$ 100,50',
  })
  expect((await use('gastos_por_categoria')).categorias).toEqual([
    { categoria: 'Alimentação', total: 'R$ 300,00', parte_dos_gastos: '74,9%', lancamentos: 1 },
    { categoria: 'Casa', total: 'R$ 100,50', parte_dos_gastos: '25,1%', lancamentos: 1 },
  ])
  expect((await use('saldo_das_contas')).contas).toEqual([
    { conta: 'Banco', saldo_registrado: 'R$ 100,00' },
  ])
})

test('busca lançamentos sem expor nem consultar as observações', async () => {
  const found = await use('lancamentos', { mes: '2026-12', busca: 'mercado' })
  expect(found).toMatchObject({ encontrados: 1, lancamentos: [{ descricao: 'Mercado' }] })
  expect(JSON.stringify(found)).not.toContain('segredo')
  expect((await use('lancamentos', { mes: '2026-12', busca: 'segredo' })).encontrados).toBe(0)
})

test('pedido errado explica o que fazer, sem detalhe interno', async () => {
  expect(await use('resumo_do_mes', { mes: 'dezembro' })).toMatch(/AAAA-MM/)
  expect(await use('lancamentos', { limite: 999 })).toMatch(/1 a 200/)
  expect(await use('lancamentos', { uid: 'outra-pessoa' })).toMatch(/não aceita/)
  expect((await legacy('tools/call', { name: 'apagar_tudo' })).body.error.code).toBe(-32602)
  expect((await post('{')).body.error.code).toBe(-32700)
  expect((await post([])).status).toBe(400)
  expect((await post(`"${'x'.repeat(40_000)}"`)).status).toBe(413)
})
