import { buildInstallmentTransactions, splitInstallmentAmounts } from './creditCards'

// Etapa 1.4: cada parcela é uma despesa própria, paga na sua data, sem fatura.
// Compras anteriores, sem este campo, continuam agrupadas por fatura.
export const DIRECT_CARD_MODE = 'direct'

export const isDirectCardInstallment = (transaction = {}) =>
  transaction.cardMode === DIRECT_CARD_MODE

const toCents = (value) => Math.round(Number(value) * 100) || 0
const sumCents = (items) => items.reduce((total, item) => total + toCents(item.amount), 0)

const INVOICE_FIELDS = ['invoiceMonth', 'invoiceClosingDate', 'cardClosingDay', 'cardDueDay']
const SERIES_FIELDS = [
  'isInstallment',
  'installmentNum',
  'installmentOf',
  'installmentGroupId',
  'originalAmount',
]
const without = (item, names) =>
  Object.fromEntries(Object.entries(item).filter(([name]) => !names.includes(name)))

// `overrides[i]` guarda somente o que a pessoa alterou na parcela sugerida.
export function buildCardInstallments({
  baseData = {},
  totalAmount,
  installments = 1,
  purchaseDate,
  firstDueDate,
  card,
  groupId,
  overrides = {},
}) {
  const items = buildInstallmentTransactions({
    baseData,
    totalAmount,
    installments,
    purchaseDate,
    firstDueDate,
    card,
    groupId,
  }).map((item, index) => {
    const date = overrides[index]?.dueDate ?? item.dueDate
    return {
      ...without(item, INVOICE_FIELDS),
      // Cartão sem cadastro: guarda só o nome informado.
      cardId: item.cardId || '',
      amount: overrides[index]?.amount ?? item.amount,
      date,
      dueDate: date,
      cardMode: DIRECT_CARD_MODE,
    }
  })

  if (items.length === 1) return [without(items[0], SERIES_FIELDS)]

  const originalAmount = sumCents(items) / 100
  return items.map((item) => ({ ...item, originalAmount }))
}

export function previewCardInstallments(options) {
  const count = Math.trunc(Number(options.installments))
  if (!options.card || !options.purchaseDate || !(count >= 1 && count <= 48)) return []
  try {
    // Falha cedo quando o total não permite ao menos um centavo por parcela.
    if (splitInstallmentAmounts(options.totalAmount, count).some((amount) => amount <= 0)) return []
    return buildCardInstallments({ ...options, installments: count, groupId: 'preview' })
  } catch {
    return []
  }
}

export function findInvalidInstallment(items, purchaseDate) {
  const index = items.findIndex(
    (item) => !(item.amount > 0) || !item.dueDate || item.dueDate < purchaseDate,
  )
  if (index < 0) return ''
  return items[index].amount > 0
    ? `Informe na parcela ${index + 1} uma data igual ou posterior à compra`
    : `Informe o valor da parcela ${index + 1}`
}

const isPaid = (item) => item.paymentStatus === 'paid' || item.isPaid === true

export function summarizeCardInstallments(transactions = [], month = '', cardId = 'all') {
  const direct = transactions.filter(
    (item) =>
      isDirectCardInstallment(item) &&
      item.type === 'expense' &&
      item.paymentStatus !== 'cancelled' &&
      (cardId === 'all' || item.cardId === cardId),
  )
  const items = direct
    .filter((item) => item.dueDate?.slice(0, 7) === month)
    .sort((first, second) => first.dueDate.localeCompare(second.dueDate))
  const future = direct.filter((item) => item.dueDate?.slice(0, 7) > month)
  const total = sumCents(items)
  const paid = sumCents(items.filter(isPaid))

  return {
    items,
    total: total / 100,
    paid: paid / 100,
    remaining: (total - paid) / 100,
    futureCount: future.length,
    futureTotal: sumCents(future) / 100,
    futureRemaining: sumCents(future.filter((item) => !isPaid(item))) / 100,
    totalFor: (key) => sumCents(direct.filter((item) => item.dueDate?.slice(0, 7) === key)) / 100,
  }
}
