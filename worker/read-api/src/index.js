// API de leitura (piloto): só consulta, só a conta configurada, só com a chave.
// Usa as mesmas regras de cálculo das telas para devolver os mesmos números.
import {
  accountSettlementState,
  registeredAccountSummary,
} from '../../../src/domain/accountTransactions.js'
import {
  moneyToCents,
  summarizeTransactions,
  transactionsForMonth,
} from '../../../src/domain/finance.js'
import { getTransactionLedgerDate } from '../../../src/domain/transactionDates.js'
import { hashKey, listCollection } from '../../email-notifications/src/firestore.js'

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

class ApiError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
    this.code = code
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

const isReady = (env) =>
  REQUIRED.every((name) => String(env[name] || '').trim()) &&
  /^[0-9a-f]{64}$/.test(env.API_KEY_SHA256) &&
  /^[A-Za-z0-9_-]{1,128}$/.test(env.PILOT_UID)

// Compara resumos de tamanho fixo sem parar na primeira diferença.
function sameDigest(left, right) {
  let difference = left.length ^ right.length
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}

async function authorized(request, env) {
  const [, key] = /^Bearer (\S{32,200})$/.exec(request.headers.get('authorization') || '') || []
  return Boolean(key) && sameDigest(await hashKey(key), env.API_KEY_SHA256)
}

async function readAll(env, name, list) {
  const items = await list(env, `users/${env.PILOT_UID}/${name}`, { limit: MAX_RECORDS })
  // Lista cortada daria totais errados sem ninguém perceber.
  if (items.length >= MAX_RECORDS) throw new ApiError(422, 'too-many-records')
  return items
}

function readMonth(params) {
  const month = params.get('month') || ''
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError(400, 'invalid-month')
  return month
}

function readLimit(params) {
  const text = params.get('limit') ?? String(DEFAULT_LIMIT)
  if (!/^\d{1,3}$/.test(text) || Number(text) < 1 || Number(text) > MAX_LIMIT) {
    throw new ApiError(400, 'invalid-limit')
  }
  return Number(text)
}

const inMonth = (transactions, month) =>
  transactionsForMonth(transactions, Number(month.slice(0, 4)), Number(month.slice(5)) - 1)

const ROUTES = {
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

  '/v1/transactions': async (env, params, list) => {
    const month = readMonth(params)
    const limit = readLimit(params)
    const matching = inMonth(await readAll(env, 'transactions', list), month).sort(
      (a, b) =>
        getTransactionLedgerDate(b).localeCompare(getTransactionLedgerDate(a)) ||
        a.id.localeCompare(b.id),
    )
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

export async function handleRequest(request, env, list = listCollection) {
  const url = new URL(request.url)
  if (request.method !== 'GET') return json({ error: 'method-not-allowed' }, 405, { allow: 'GET' })

  const ready = isReady(env)
  if (url.pathname === '/health') return json({ ok: ready }, ready ? 200 : 503)
  if (!ready) return json({ error: 'service-unavailable' }, 503)

  // Sem chave válida, a resposta é a mesma para qualquer endereço.
  if (!(await authorized(request, env))) {
    return json({ error: 'unauthorized' }, 401, { 'www-authenticate': 'Bearer' })
  }

  const route = Object.hasOwn(ROUTES, url.pathname) && ROUTES[url.pathname]
  if (!route) return json({ error: 'not-found' }, 404)

  try {
    return json(await route(env, url.searchParams, list))
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.code }, error.status)
    // A mensagem original pode trazer caminho com UID ou dados: não vai para o log.
    console.error('[Meu Real] API de leitura: falha na consulta.', error?.name)
    return json({ error: 'upstream-error' }, 502)
  }
}

export default { fetch: (request, env) => handleRequest(request, env) }
