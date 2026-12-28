// src/utils/index.jsx
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getTransactionLedgerDate } from '../domain/transactionDates'

// ── CAPITALIZE ──
export const capitalize = (str) => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

// ── CURRENCY ──
export const formatCurrency = (value, options = {}) => {
  const { compact = false } = options
  if (compact && Math.abs(value) >= 1000) {
    const sign = value < 0 ? '-' : ''
    const divisor = Math.abs(value) >= 1000000 ? 1000000 : 1000
    const unit = divisor === 1000000 ? 'mi' : 'mil'
    const amount = new Intl.NumberFormat('pt-BR', {
      maximumFractionDigits: 1,
    }).format(Math.abs(value) / divisor)
    return `${sign}R$ ${amount} ${unit}`
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

// ── DATE ──
export const formatDate = (date, fmt = 'dd/MM/yyyy') => {
  if (!date) return ''
  const d = typeof date === 'string' ? parseISO(date) : date
  return format(d, fmt, { locale: ptBR })
}

export const formatRelativeDate = (date) => {
  if (!date) return ''
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  const diff = differenceInCalendarDays(now, d)
  if (diff === -1) return 'Amanhã'
  if (diff < -1 && diff > -7) return `Daqui a ${Math.abs(diff)} dias`
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  if (diff > 1 && diff < 7) return `${diff} dias atrás`
  return formatDate(d)
}

// ── PAYMENT METHODS ──
export const PAYMENT_METHODS = [
  { id: 'pix', label: 'Pix' },
  { id: 'credit_card', label: 'Cartão de Crédito' },
  { id: 'debit_card', label: 'Cartão de Débito' },
  { id: 'cash', label: 'Dinheiro' },
  { id: 'transfer', label: 'Transferência' },
  { id: 'boleto', label: 'Boleto' },
]

export const getPaymentLabel = (id) => PAYMENT_METHODS.find((m) => m.id === id)?.label || id

// ── CSV EXPORT ──
export const downloadFile = (content, name, type) => {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob([content], { type }))
  anchor.download = name
  anchor.click()
  // O Safari ainda lê o endereço depois do clique.
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60_000)
}

export const exportToCSV = (transactions) => {
  const headers = [
    'Data',
    'Vencimento',
    'Tipo',
    'Descrição',
    'Categoria',
    'Valor',
    'Forma de pagamento',
    'Status pagamento',
    'Pago em',
    'Poupança',
    'Conta ID',
  ]

  const paidAtIso = (value) => {
    if (!value) return ''

    const candidate =
      typeof value?.toDate === 'function'
        ? value.toDate()
        : value instanceof Date
          ? value
          : new Date(value)

    return Number.isNaN(candidate?.getTime?.()) ? '' : candidate.toISOString()
  }

  const rows = transactions.map((t) => {
    const paymentStatus =
      t.paymentStatus || (t.isPaid === true ? 'paid' : t.isPaid === false ? 'pending' : 'unknown')

    return [
      formatDate(getTransactionLedgerDate(t)),
      t.dueDate ? formatDate(t.dueDate) : '',
      t.isSavings ? 'Poupança' : t.type === 'income' ? 'Receita' : 'Despesa',
      t.description || '',
      t.categoryName || '',
      Number(t.amount).toFixed(2).replace('.', ','),
      getPaymentLabel(t.paymentMethod),
      paymentStatus,
      paidAtIso(t.paidAt),
      t.isSavings ? 'Sim' : 'Não',
      t.accountId || '',
    ]
  })

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
    .join('\n')

  downloadFile(
    '\ufeff' + csv,
    `meu-real-${format(new Date(), 'yyyy-MM-dd')}.csv`,
    'text/csv;charset=utf-8;',
  )
}

// ── IMPORT CSV ──
export const parseCSVImport = (csvText) => {
  const lines = csvText.trim().split(/\r?\n/)
  if (lines.length < 2) return []

  const parseLine = (line) =>
    line.split(';').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"').trim())

  const headers = parseLine(lines[0])

  const headerIndex = (...names) => headers.findIndex((header) => names.includes(header))

  const cell = (cols, names, fallbackIndex = -1) => {
    const index = headerIndex(...names)
    const resolved = index >= 0 ? index : fallbackIndex
    return resolved >= 0 ? cols[resolved] || '' : ''
  }

  const parseBrDate = (value) => {
    if (!value) return ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
      return value.split('/').reverse().join('-')
    }
    return ''
  }

  const validPaymentStatuses = new Set(['unknown', 'pending', 'paid', 'cancelled'])

  const txs = []

  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i])

    const date = cell(cols, ['Data'], 0)
    const dueDate = cell(cols, ['Vencimento'])
    const type = cell(cols, ['Tipo'], 1)
    const description = cell(cols, ['Descrição'], 2)
    const category = cell(cols, ['Categoria'], 3)
    const value = cell(cols, ['Valor'], 4)
    const paymentLabel = cell(cols, ['Forma de pagamento', 'Pagamento'], 5)
    const paymentStatus = cell(cols, ['Status pagamento'])
    const paidAt = cell(cols, ['Pago em'])

    const amount = parseFloat(String(value).replace(/\./g, '').replace(',', '.'))

    if (!Number.isFinite(amount)) continue

    const paymentMethod =
      PAYMENT_METHODS.find((method) => method.id === paymentLabel || method.label === paymentLabel)
        ?.id || 'pix'

    const transaction = {
      date: parseBrDate(date),
      type: type === 'Receita' || type === 'Poupança' ? 'income' : 'expense',
      isSavings: type === 'Poupança',
      description,
      categoryName: category,
      amount,
      paymentMethod,
    }

    const parsedDueDate = parseBrDate(dueDate)
    if (parsedDueDate) {
      transaction.dueDate = parsedDueDate
    }

    if (
      transaction.type === 'expense' &&
      !transaction.isSavings &&
      validPaymentStatuses.has(paymentStatus)
    ) {
      transaction.paymentStatus = paymentStatus

      if (paymentStatus === 'paid') {
        transaction.isPaid = true
      } else if (paymentStatus === 'pending' || paymentStatus === 'cancelled') {
        transaction.isPaid = false
      }
    }

    if (transaction.paymentStatus === 'paid' && paidAt) {
      const parsedPaidAt = new Date(paidAt)
      if (!Number.isNaN(parsedPaidAt.getTime())) {
        transaction.paidAt = parsedPaidAt
      }
    }

    txs.push(transaction)
  }

  return txs
}
