// Cadastro pelo assistente: valida o pedido e monta o lançamento igual ao formulário do app.
import { buildCardInstallments } from '../../../src/domain/cardInstallments.js'
import { moneyToCents } from '../../../src/domain/finance.js'
import {
  createPaymentStatusChange,
  ensureTransactionPaymentDefaults,
} from '../../../src/domain/paymentControl.js'
import { formatTransactionIsoDate } from '../../../src/domain/transactionDates.js'
import { normalizeSearchText } from '../../../src/domain/textSearch.js'

export const DAILY_LIMIT = 30
export const CODE_MINUTES = 10
const MAX_CENTS = 100_000_000
const PAST_DAYS = 366
const FUTURE_DAYS = 731

export const METHODS = {
  pix: 'Pix',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  cash: 'Dinheiro',
  transfer: 'Transferência',
  boleto: 'Boleto',
}
const FIELDS = [
  'type',
  'amountCents',
  'description',
  'category',
  'paymentMethod',
  'date',
  'dueDate',
  'paymentDate',
  'card',
]

export class EntryError extends Error {
  constructor(code, message, options) {
    super(message)
    this.code = code
    this.options = options
  }
}

const iso = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
const shift = (date, days) =>
  iso(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12))

function readDate(input, name, today) {
  const value = input[name]
  if (value === undefined || value === '') return ''
  const [year, month, day] = String(value).split('-').map(Number)
  if (typeof value !== 'string' || iso(new Date(year, month - 1, day, 12)) !== value) {
    throw new EntryError('invalid-date', `Use ${name} no formato AAAA-MM-DD.`)
  }
  if (value < shift(today, -PAST_DAYS) || value > shift(today, FUTURE_DAYS)) {
    throw new EntryError('invalid-date', `A data em ${name} está longe demais. Confira o ano.`)
  }
  return value
}

function readText(input, name, limit) {
  const value = input[name] ?? ''
  // Quebras e caracteres de controle viram espaço: o texto aparece em uma linha só.
  const text = typeof value === 'string' ? value.replace(/[\s\p{C}]+/gu, ' ').trim() : null
  if (text === null || text.length > limit) {
    throw new EntryError(`invalid-${name}`, `${name} precisa ser um texto de até ${limit} letras.`)
  }
  return text
}

const byName = (items, name) =>
  items.filter((item) => normalizeSearchText(item.name) === normalizeSearchText(name))

export const categoriesOf = (categories, type) =>
  categories
    .filter((item) => (item.type === type || item.type === 'both') && item.name)
    .sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'))

export function buildEntry(input, { categories, creditCards, today }) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new EntryError('invalid-body', 'Envie um objeto JSON.')
  }
  const unknown = Object.keys(input).find((name) => !FIELDS.includes(name))
  // Campo ignorado em silêncio gravaria algo diferente do que a pessoa pediu.
  if (unknown) {
    throw new EntryError('unknown-field', 'Há um campo que não existe aqui.', FIELDS)
  }

  const { type, amountCents, paymentMethod } = input
  if (type !== 'income' && type !== 'expense') {
    throw new EntryError('invalid-type', 'Use income para receita ou expense para despesa.', [
      'income',
      'expense',
    ])
  }
  if (!Number.isInteger(amountCents) || amountCents < 1 || amountCents > MAX_CENTS) {
    throw new EntryError(
      'invalid-amount',
      'amountCents é um número inteiro, em centavos: R$ 85,00 vira 8500. Máximo: R$ 1.000.000,00.',
    )
  }
  const description = readText(input, 'description', 120)
  if (!description) throw new EntryError('invalid-description', 'Diga o que é o lançamento.')

  const options = categoriesOf(categories, type)
  const [category, sameName] = byName(options, readText(input, 'category', 120))
  if (sameName) {
    throw new EntryError('ambiguous-category', 'Há mais de uma categoria com esse nome. Use o app.')
  }
  if (!category) {
    throw new EntryError(
      'unknown-category',
      'Escolha uma das categorias da lista.',
      options.map(({ name }) => name),
    )
  }

  const onCard = paymentMethod === 'credit_card'
  if (!Object.hasOwn(METHODS, String(paymentMethod)) || (onCard && type === 'income')) {
    throw new EntryError(
      'invalid-payment-method',
      'Escolha uma forma de pagamento da lista. Receita não usa cartão de crédito.',
      Object.keys(METHODS).filter((name) => type === 'expense' || name !== 'credit_card'),
    )
  }

  const now = iso(today)
  const date = readDate(input, 'date', today)
  const dueDate = readDate(input, 'dueDate', today)
  const paymentDate = readDate(input, 'paymentDate', today)
  if (date > now) {
    throw new EntryError(
      'future-date',
      'date é o dia em que já aconteceu. Se ainda vai ser pago ou recebido, use dueDate.',
    )
  }

  const baseData = {
    type,
    isSavings: false,
    description,
    categoryId: category.id,
    categoryName: category.name,
    categoryColor: category.color || '',
    categoryIcon: category.icon || '',
    paymentMethod,
    notes: '',
    isRecurring: false,
    origin: 'muse',
  }
  const amount = amountCents / 100

  if (onCard) {
    if (dueDate) throw new EntryError('invalid-date', 'No cartão, use paymentDate, e não dueDate.')
    if (!paymentDate) {
      throw new EntryError(
        'missing-payment-date',
        'Pergunte em que dia a pessoa vai pagar o cartão.',
      )
    }
    const purchaseDate = date || now
    if (paymentDate < purchaseDate) {
      throw new EntryError('invalid-date', 'O pagamento não pode ser antes da compra.')
    }
    const name = readText(input, 'card', 60)
    const active = creditCards.filter((card) => card.active !== false)
    const found = name ? byName(active, name) : []
    if (found.length > 1) {
      throw new EntryError('ambiguous-card', 'Há mais de um cartão com esse nome. Use o app.')
    }
    const [purchase] = buildCardInstallments({
      baseData,
      totalAmount: amount,
      purchaseDate,
      firstDueDate: paymentDate,
      // Cadastro do cartão é opcional: sem ele, vale só o nome informado.
      card: found[0] || { name },
    })
    // O mesmo passo final do app: a compra nasce "a pagar".
    return ensureTransactionPaymentDefaults(purchase)
  }

  if (paymentDate || input.card) {
    throw new EntryError('invalid-date', 'paymentDate e card só valem para cartão de crédito.')
  }
  if (date && dueDate) {
    throw new EntryError(
      'choose-one-date',
      'Use date se já foi pago ou recebido, ou dueDate se ainda não foi. Nunca os dois.',
    )
  }
  return {
    ...baseData,
    amount,
    // A conta a pagar fica no mês em que vence, como a compra no cartão.
    date: dueDate || date || now,
    dueDate: type === 'expense' ? dueDate : '',
    ...createPaymentStatusChange(!dueDate),
  }
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const reais = (amount) => currency.format(amount).replace(/\u00a0/g, ' ')

// O texto que a pessoa precisa ler antes de confirmar. O que ela digitou vai entre aspas, para um
// nome como "Café · pago em 01/12" não se passar por outro campo.
const quoted = (text) => `"${text.replace(/["“”]/g, "'")}"`

function describePayment(entry) {
  if (!entry.isCreditPurchase) return METHODS[entry.paymentMethod]
  if (!entry.cardName) return 'Cartão de crédito'
  if (!entry.cardId) return `Cartão de crédito ${quoted(entry.cardName)}, sem cadastro no app`
  const digits = entry.cardLast4 ? ` final ${entry.cardLast4}` : ''
  return `Cartão de crédito ${quoted(entry.cardName)}${digits}`
}

export function describeEntry(entry) {
  const income = entry.type === 'income'
  const day = formatTransactionIsoDate(entry.date)
  const situation = entry.isCreditPurchase
    ? `comprado em ${formatTransactionIsoDate(entry.purchaseDate)}, a pagar em ${day}`
    : entry.isPaid
      ? `${income ? 'recebido' : 'pago'} em ${day}`
      : `${income ? 'a receber' : 'a pagar'} em ${day}`
  return [
    `${income ? 'Receita' : 'Despesa'} de ${reais(entry.amount)}`,
    quoted(entry.description),
    `Categoria: ${entry.categoryName}`,
    describePayment(entry),
    situation,
  ].join(' · ')
}

export const similarEntries = (entry, sameDay) =>
  sameDay
    .filter(
      (item) =>
        item.type === entry.type &&
        item.paymentStatus !== 'cancelled' &&
        moneyToCents(item.amount) === moneyToCents(entry.amount),
    )
    .map((item) => String(item.description || 'Sem descrição'))
    .slice(0, 5)

const encoder = new TextEncoder()
const toText = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const toBytes = (text) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0))

// A chave deriva de um segredo que só o servidor tem; quem chama a API não consegue forjar.
async function codeKey(secret) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`rascunho:${secret}`))
  return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
}

// O rascunho viaja dentro do código, assinado: nada fica guardado antes da confirmação.
export async function createCode(entry, secret, now = Date.now()) {
  const id = `muse-${crypto.randomUUID().replace(/-/g, '')}`
  const body = toText(
    encoder.encode(JSON.stringify({ id, expiresAt: now + CODE_MINUTES * 60_000, entry })),
  )
  const signature = await crypto.subtle.sign('HMAC', await codeKey(secret), encoder.encode(body))
  return `${body}.${toText(new Uint8Array(signature))}`
}

export async function readCode(code, secret, now = Date.now()) {
  const [, body, signature] =
    /^([\w-]{20,6000})\.([\w-]{43})$/.exec(typeof code === 'string' ? code.trim() : '') || []
  const valid =
    body &&
    (await crypto.subtle.verify(
      'HMAC',
      await codeKey(secret),
      toBytes(signature),
      encoder.encode(body),
    ))
  if (!valid) {
    throw new EntryError(
      'invalid-code',
      'Código inválido. Envie exatamente o confirmCode recebido.',
    )
  }
  const draft = JSON.parse(new TextDecoder().decode(toBytes(body)))
  if (draft.expiresAt < now) {
    throw new EntryError(
      'expired-code',
      'O código venceu. Prepare o lançamento de novo e confirme.',
    )
  }
  return draft
}
