// API do piloto: consulta com uma chave e, com outra, cria lançamentos. Só a conta configurada.
// Usa as mesmas regras de cálculo das telas para devolver os mesmos números.
import {
  accountSettlementState,
  registeredAccountSummary,
} from '../../../src/domain/accountTransactions.js'
import { categoryCompositionFromTransactions } from '../../../src/domain/categoryComposition.js'
import {
  moneyToCents,
  summarizeTransactions,
  transactionsForMonth,
} from '../../../src/domain/finance.js'
import { buildPaymentControlOverview } from '../../../src/domain/paymentControl.js'
import {
  buildStatementPdf,
  monthRange,
  nextMonth,
  statementFileName,
} from '../../../src/domain/statementPdf.js'
import { searchWords, transactionMatchesSearch } from '../../../src/domain/textSearch.js'
import { getTransactionLedgerDate } from '../../../src/domain/transactionDates.js'
import { hashKey, listCollection } from '../../email-notifications/src/firestore.js'
import {
  CODE_MINUTES,
  DAILY_LIMIT,
  EntryError,
  METHODS,
  buildEntry,
  categoriesOf,
  createCode,
  describeEntry,
  readCode,
  similarEntries,
} from './entries.js'
import { handleMcp } from './mcp.js'
import { StepError, createStore } from './store.js'

const REQUIRED = [
  'FIREBASE_PROJECT_ID',
  'GOOGLE_CLIENT_EMAIL',
  'GOOGLE_PRIVATE_KEY',
  'PILOT_UID',
  'API_KEY_SHA256',
]
const MAX_RECORDS = 5000
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200
const MAX_REPORT_MONTHS = 12
const MAX_BODY = 10_000

class ApiError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
    this.code = code
  }
}

class FileBody {
  constructor(bytes, name) {
    this.bytes = bytes
    this.name = name
  }
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json;charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  })

const SHA256 = /^[0-9a-f]{64}$/

const isReady = (env) =>
  REQUIRED.every((name) => String(env[name] || '').trim()) &&
  SHA256.test(env.API_KEY_SHA256) &&
  /^[A-Za-z0-9_-]{1,128}$/.test(env.PILOT_UID)

// Compara resumos de tamanho fixo sem parar na primeira diferença.
function sameDigest(left, right) {
  let difference = left.length ^ right.length
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}

// 'read' consulta; 'write' só cadastra. Uma chave não faz o papel da outra.
async function authorizedRole(request, env) {
  const [, key] = /^Bearer (\S{32,200})$/.exec(request.headers.get('authorization') || '') || []
  if (!key) return null
  const digest = await hashKey(key)
  if (sameDigest(digest, env.API_KEY_SHA256)) return 'read'
  const writeDigest = String(env.WRITE_API_KEY_SHA256 || '')
  return SHA256.test(writeDigest) && sameDigest(digest, writeDigest) ? 'write' : null
}

async function readAll(env, name, list) {
  const items = await list(env, `users/${env.PILOT_UID}/${name}`, { limit: MAX_RECORDS })
  // Lista cortada daria totais errados sem ninguém perceber.
  if (items.length >= MAX_RECORDS) throw new ApiError(422, 'too-many-records')
  return items
}

const MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/

function readMonth(params) {
  const month = params.get('month') || ''
  if (!MONTH.test(month)) throw new ApiError(400, 'invalid-month')
  return month
}

// Relatório de um mês ou, com `until`, de até 12 meses seguidos.
function readMonths(params) {
  const first = readMonth(params)
  const last = params.get('until') || first
  if (!MONTH.test(last)) throw new ApiError(400, 'invalid-month')
  const months = []
  for (let month = first; month <= last && months.length <= MAX_REPORT_MONTHS;) {
    months.push(month)
    month = nextMonth(month)
  }
  if (months.length === 0 || months.length > MAX_REPORT_MONTHS) {
    throw new ApiError(400, 'invalid-period')
  }
  return months
}

function readLimit(params) {
  const text = params.get('limit') ?? String(DEFAULT_LIMIT)
  if (!/^\d{1,3}$/.test(text) || Number(text) < 1 || Number(text) > MAX_LIMIT) {
    throw new ApiError(400, 'invalid-limit')
  }
  return Number(text)
}

// O servidor roda em UTC; "hoje" e "este mês" são os do Brasil.
function brazilNow(now = new Date()) {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
    .format(now)
    .split('-')
    .map(Number)
  return new Date(year, month - 1, day, 12)
}

const inMonth = (transactions, month) =>
  transactionsForMonth(transactions, Number(month.slice(0, 4)), Number(month.slice(5)) - 1)

const byMostRecent = (a, b) =>
  getTransactionLedgerDate(b).localeCompare(getTransactionLedgerDate(a)) || a.id.localeCompare(b.id)

const KINDS = { income: 'Receitas', expense: 'Despesas', savings: 'Reservas' }

const ROUTES = {
  // O mesmo relatório do botão PDF do app.
  '/v1/report.pdf': async (env, params, list) => {
    const months = readMonths(params)
    const type = params.get('type') || ''
    if (type && !Object.hasOwn(KINDS, type)) throw new ApiError(400, 'invalid-type')
    const search = (params.get('search') || '').slice(0, 100).trim()
    const [transactions, categories, creditCards, invoiceEvents] = await Promise.all([
      readAll(env, 'transactions', list),
      readAll(env, 'categories', list),
      readAll(env, 'creditCards', list),
      readAll(env, 'invoiceEvents', list),
    ])
    const words = searchWords(search)
    const selected = months
      .flatMap((month) => inMonth(transactions, month))
      .filter((item) => !type || (item.isSavings ? 'savings' : item.type) === type)
      .filter(({ notes: _notes, ...item }) => transactionMatchesSearch(item, words))
      .sort(byMostRecent)
    const range = monthRange(months[0], months.at(-1))
    return new FileBody(
      buildStatementPdf({
        transactions: selected,
        allTransactions: transactions,
        categories,
        creditCards,
        invoiceEvents,
        range,
        title: (params.get('title') || '').slice(0, 80).trim(),
        filters: [KINDS[type], search && `Busca: ${search}`].filter(Boolean).join(' · '),
        now: brazilNow(),
        generatedAt: new Date(),
        timeZone: 'America/Sao_Paulo',
      }),
      statementFileName(range),
    )
  },

  '/v1/summary': async (env, params, list) => {
    const month = readMonth(params)
    const summary = summarizeTransactions(inMonth(await readAll(env, 'transactions', list), month))
    return {
      month,
      currency: 'BRL',
      incomeCents: moneyToCents(summary.income),
      expensesCents: moneyToCents(summary.expenses),
      savingsCents: moneyToCents(summary.savings),
      resultCents: moneyToCents(summary.balance),
      count: summary.count,
    }
  },

  '/v1/categories': async (env, params, list) => {
    const month = readMonth(params)
    const [transactions, categories] = await Promise.all([
      readAll(env, 'transactions', list),
      readAll(env, 'categories', list),
    ])
    return {
      month,
      currency: 'BRL',
      categories: categoryCompositionFromTransactions(inMonth(transactions, month), categories).map(
        (item) => ({
          name: item.categoryName,
          totalCents: moneyToCents(item.total),
          sharePercent: Math.round(item.sharePercent * 10) / 10,
          count: item.count,
        }),
      ),
    }
  },

  // Os mesmos números de "Contas do mês" no Início.
  '/v1/payments': async (env, params, list) => {
    const month = readMonth(params)
    const [transactions, creditCards, invoiceEvents] = await Promise.all([
      readAll(env, 'transactions', list),
      readAll(env, 'creditCards', list),
      readAll(env, 'invoiceEvents', list),
    ])
    const [year, number] = month.split('-').map(Number)
    const lastDay = new Date(year, number, 0).getDate()
    const summary = buildPaymentControlOverview({
      transactions,
      creditCards,
      invoiceEvents,
      bounds: { start: `${month}-01`, end: `${month}-${lastDay}` },
      now: brazilNow(),
    })
    return {
      month,
      currency: 'BRL',
      totalCents: moneyToCents(summary.committedAmount),
      paidCents: moneyToCents(summary.paidAmount),
      toPayCents: moneyToCents(summary.toPayAmount),
      overdueCents: moneyToCents(summary.overdueAmount),
      dueNext7DaysCents: moneyToCents(summary.dueNext7DaysAmount),
      toConfirmCents: moneyToCents(summary.unknownAmount),
      count: summary.totalCount,
      paidCount: summary.paidCount,
      toConfirmCount: summary.unknownCount,
    }
  },

  '/v1/transactions': async (env, params, list) => {
    const month = readMonth(params)
    const limit = readLimit(params)
    const words = searchWords((params.get('search') || '').slice(0, 100))
    const matching = inMonth(await readAll(env, 'transactions', list), month)
      // A busca ignora as observações, que esta API não devolve.
      .filter(({ notes: _notes, ...item }) => transactionMatchesSearch(item, words))
      .sort(byMostRecent)
    return {
      month,
      currency: 'BRL',
      total: matching.length,
      // Campos escolhidos um a um: observações, anexos e auditoria não saem daqui.
      transactions: matching.slice(0, limit).map((item) => ({
        id: item.id,
        date: getTransactionLedgerDate(item),
        type: item.isSavings ? 'savings' : item.type,
        ...(item.isSavings ? { movement: item.savingsMovement || 'deposit' } : {}),
        description: String(item.description || ''),
        category: String(item.categoryName || ''),
        amountCents: moneyToCents(item.amount),
        payment: accountSettlementState(item),
      })),
    }
  },

  '/v1/accounts': async (env, _params, list) => {
    const [accounts, transactions] = await Promise.all([
      readAll(env, 'accounts', list),
      readAll(env, 'transactions', list),
    ])
    return {
      currency: 'BRL',
      accounts: accounts
        .filter(({ archived }) => !archived)
        .map((account) => ({
          id: account.id,
          name: account.name,
          type: account.type,
          registeredBalanceCents: registeredAccountSummary(account, transactions)?.balance ?? null,
        })),
    }
  },
}

async function query(path, params, env, list) {
  const route = Object.hasOwn(ROUTES, path) && ROUTES[path]
  if (!route) return { status: 404, body: { error: 'not-found' } }

  try {
    return { status: 200, body: await route(env, params, list) }
  } catch (error) {
    if (error instanceof ApiError) return { status: error.status, body: { error: error.code } }
    // A mensagem original pode trazer caminho com UID ou dados: não vai para o log.
    console.error('[Meu Real] API de leitura: falha na consulta.', error?.name)
    return { status: 502, body: { error: 'upstream-error' } }
  }
}

async function readBody(request) {
  const text = await request.text()
  if (text.length > MAX_BODY) throw new EntryError('invalid-body', 'O pedido é grande demais.')
  try {
    return JSON.parse(text)
  } catch {
    throw new EntryError('invalid-body', 'Envie um objeto JSON.')
  }
}

// Meia-noite no Brasil, que não tem mais horário de verão.
const startOfBrazilDay = (today) =>
  new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 3))

async function requireDailyRoom(store) {
  if ((await store.createdSince(startOfBrazilDay(brazilNow()))) >= DAILY_LIMIT) {
    throw new EntryError(
      'daily-limit',
      `O limite é de ${DAILY_LIMIT} cadastros por dia. Use o app.`,
    )
  }
}

// Cadastro em dois passos: o rascunho não grava nada; só o código dele, confirmado, grava.
const WRITE_ROUTES = {
  'GET /v1/options': async (_request, _env, store) => {
    const [categories, creditCards] = await Promise.all([store.categories(), store.creditCards()])
    const names = (items) => items.map(({ name }) => name)
    return {
      incomeCategories: names(categoriesOf(categories, 'income')),
      expenseCategories: names(categoriesOf(categories, 'expense')),
      paymentMethods: METHODS,
      cards: names(creditCards.filter(({ active }) => active !== false)),
    }
  },

  // Percorre todo o caminho da gravação sem gravar: sessão, regras do banco e permissões.
  'GET /v1/write-check': async (_request, _env, store) => {
    await store.exists(`muse-${'0'.repeat(32)}`)
    return { ok: true }
  },

  'POST /v1/drafts': async (request, env, store) => {
    const input = await readBody(request)
    const [categories, creditCards] = await Promise.all([
      store.categories(),
      input?.paymentMethod === 'credit_card' ? store.creditCards() : [],
    ])
    const entry = buildEntry(input, { categories, creditCards, today: brazilNow() })
    const [sameDay] = await Promise.all([store.onDate(entry.date), requireDailyRoom(store)])
    const similar = similarEntries(entry, sameDay)
    return {
      saved: false,
      summary: describeEntry(entry),
      similar,
      nextStep: similar.length
        ? 'Já existe lançamento com o mesmo valor e data. Mostre isso e o resumo, e pergunte se é outro.'
        : 'Mostre o resumo e pergunte se pode salvar. Só envie o confirmCode depois do sim.',
      confirmCode: await createCode(entry, env.GOOGLE_PRIVATE_KEY),
      expiresInMinutes: CODE_MINUTES,
    }
  },

  'POST /v1/transactions': async (request, env, store) => {
    const { confirmCode } = (await readBody(request)) || {}
    const { id, entry } = await readCode(confirmCode, env.GOOGLE_PRIVATE_KEY)
    const summary = describeEntry(entry)
    if (await store.exists(id)) return { saved: true, repeated: true, id, summary }
    await requireDailyRoom(store)
    const created = await store.create(id, entry)
    return {
      saved: true,
      repeated: !created,
      id,
      summary,
      ...(store.demo ? { demo: true, note: 'Ambiente de teste: nada foi gravado.' } : {}),
    }
  },
}

async function write(name, request, env, store) {
  try {
    return json(await WRITE_ROUTES[name](request, env, store))
  } catch (error) {
    if (error instanceof EntryError) {
      const { code, message, options } = error
      return json({ error: code, message, ...(options ? { options } : {}) }, 422)
    }
    if (error instanceof ApiError) return json({ error: error.code }, error.status)
    // Só a etapa e o código: a mensagem do banco pode trazer dados da conta.
    const place = error instanceof StepError ? { step: error.step, status: error.status } : {}
    console.error('[Meu Real] API de cadastro: falha.', place)
    return json(
      { error: 'upstream-error', message: 'Não foi possível concluir agora.', ...place },
      502,
    )
  }
}

export async function handleRequest(request, env, list = listCollection, openStore = createStore) {
  const url = new URL(request.url)
  const isMcp = url.pathname === '/mcp'
  const name = `${request.method} ${url.pathname}`
  const isWrite = Object.hasOwn(WRITE_ROUTES, name)
  const method = isMcp ? 'POST' : 'GET'
  if (request.method !== method && !isWrite) {
    return json({ error: 'method-not-allowed' }, 405, { allow: method })
  }

  const ready = isReady(env)
  if (url.pathname === '/health') return json({ ok: ready }, ready ? 200 : 503)
  if (!ready) return json({ error: 'service-unavailable' }, 503)

  const address = request.headers.get('cf-connecting-ip') || 'sem-endereco'
  if (env.LIMITER && !(await env.LIMITER.limit({ key: address })).success) {
    return json({ error: 'too-many-requests' }, 429, { 'retry-after': '60' })
  }

  // Sem chave válida, a resposta é a mesma para qualquer endereço.
  const role = await authorizedRole(request, env)
  if (!role) return json({ error: 'unauthorized' }, 401, { 'www-authenticate': 'Bearer' })
  if (isWrite !== (role === 'write')) {
    return json({ error: role === 'write' ? 'write-key-only-writes' : 'read-key-only-reads' }, 403)
  }
  if (isWrite) return write(name, request, env, openStore(env))

  if (isMcp) {
    return handleMcp(request, {
      today: brazilNow(),
      read: (path, params) => query(path, params, env, list),
    })
  }

  const { status, body } = await query(url.pathname, url.searchParams, env, list)
  if (body instanceof FileBody) {
    return new Response(body.bytes, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${body.name}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  }
  return json(body, status)
}

export default { fetch: (request, env) => handleRequest(request, env) }
