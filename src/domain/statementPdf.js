// Relatório em PDF do Meu Real. O app e a API de leitura usam este mesmo desenho.
import { PAGE, createPdf, toWinAnsi, textWidth, wrapText } from '../utils/pdfWriter'
import { categoryCompositionFromTransactions } from './categoryComposition'
import { isStructuredCreditTransaction } from './creditCardCenter'
import { moneyToCents, summarizeTransactions } from './finance'
import {
  PAYMENT_STATUS,
  buildPaymentControlOverview,
  buildPaymentStatusIndex,
  getTransactionPaymentState,
  getTransactionPaymentStatus,
} from './paymentControl'
import { getTransactionLedgerDate } from './transactionDates'
import { getKind } from './transactionKind'

// As cores do tema claro (src/styles/tokens.css).
const COLOR = {
  text: '#10233e',
  soft: '#506179',
  line: '#e2eaf5',
  subtle: '#f0f5fc',
  brand: '#1558bd',
  brandDark: '#12499c',
  brandLight: '#3478e5',
  track: '#deecff',
  success: '#245b3b',
  danger: '#7f3832',
  savings: '#113b78',
  warning: '#7a5421',
  white: '#ffffff',
}
const MARGIN = 36
const WIDTH = PAGE.width - MARGIN * 2
const RIGHT = PAGE.width - MARGIN
const BOTTOM = PAGE.height - 52

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (value) => currency.format(moneyToCents(value) / 100)
// Texto só com emojis ou de outro alfabeto não tem desenho nesta fonte: vale o nome padrão.
const printable = (text) => (toWinAnsi(text) ? text : '')
const shortDate = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '-')

const METHODS = {
  pix: 'Pix',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  cash: 'Dinheiro',
  transfer: 'Transferência',
  boleto: 'Boleto',
}

const { CANCELLED, OVERDUE, PAID, PARTIAL, UNKNOWN } = PAYMENT_STATUS

// As mesmas palavras e cores da lista de lançamentos.
function settlement(item, { statusIndex = new Map(), now } = {}) {
  if (item.isSavings) {
    return [item.savingsMovement === 'withdrawal' ? 'Retirada' : 'Guardado', COLOR.soft]
  }
  const income = item.type === 'income'
  const invoice = isStructuredCreditTransaction(item)
  const status = invoice
    ? getTransactionPaymentState(item, statusIndex).status
    : getTransactionPaymentStatus(item, now)

  if (status === CANCELLED) return ['Cancelado', COLOR.soft]
  if (income) {
    // Receita antiga não guarda se foi recebida; a tela também não mostra situação.
    if (status === UNKNOWN) return ['', COLOR.soft]
    return status === PAID ? ['Recebido', COLOR.success] : ['A receber', COLOR.warning]
  }
  if (status === PAID) return [invoice ? 'Fatura paga' : 'Pago', COLOR.success]
  if (status === OVERDUE) return [invoice ? 'Fatura atrasada' : 'Atrasado', COLOR.danger]
  if (status === PARTIAL) return [invoice ? 'Fatura parcial' : 'Parcial', COLOR.warning]
  if (status === UNKNOWN) return ['Para confirmar', COLOR.warning]
  return [invoice ? 'Na fatura' : 'Pendente', COLOR.warning]
}

export function statementRow(item, context) {
  const kind = getKind(item)
  const cancelled = item.paymentStatus === CANCELLED
  const installment =
    item.isInstallment && item.installmentNum && item.installmentOf
      ? ` (${item.installmentNum}/${item.installmentOf})`
      : ''
  const name =
    { income: 'Receita', savings: 'Reserva', expense: 'Despesa' }[kind] || 'Transferência'
  const sign = {
    income: '+',
    expense: '−',
    savings: item.savingsMovement === 'withdrawal' ? '−' : '+',
  }[kind]
  const [status, statusColor] = settlement(item, context)
  return {
    date: shortDate(getTransactionLedgerDate(item)),
    description: `${printable(item.description) || name}${installment}`,
    detail: [
      toWinAnsi(item.categoryName) || name,
      METHODS[item.paymentMethod] || item.paymentMethod,
    ]
      .filter(Boolean)
      .join(' · '),
    status,
    statusColor,
    amount: `${cancelled ? '' : sign || ''}${money(item.amount)}`,
    color: cancelled
      ? COLOR.soft
      : { income: COLOR.success, expense: COLOR.danger, savings: COLOR.savings }[kind] ||
        COLOR.text,
  }
}

function header(pdf, { title, note, generatedAt }) {
  pdf.box(MARGIN - 12, 24, WIDTH + 24, 84, { radius: 18, fill: COLOR.brand, gradient: true })
  pdf.box(MARGIN + 6, 46, 40, 40, { radius: 11, fill: COLOR.white })
  pdf.path(
    [
      [MARGIN + 15, 73],
      [MARGIN + 23, 65],
      [MARGIN + 28, 70],
      [MARGIN + 37, 60],
    ],
    { color: COLOR.brand, width: 2.4 },
  )
  pdf.path(
    [
      [MARGIN + 31, 60],
      [MARGIN + 37, 60],
      [MARGIN + 37, 66],
    ],
    { color: COLOR.brand, width: 2.4 },
  )
  const left = MARGIN + 58
  const width = WIDTH - 66
  pdf.text('Meu Real', left, 53, { size: 10.5, color: COLOR.white, bold: true })
  pdf.encoded(wrapText(title, width, 17, { bold: true })[0], left, 73, {
    size: 17,
    color: COLOR.white,
    bold: true,
  })
  const lines = [`Gerado em ${generatedAt}`, note].filter(Boolean)
  pdf.encoded(wrapText(lines.join(' · '), width, 9.5)[0], left, 90, {
    size: 9.5,
    color: COLOR.white,
  })
}

function summaryCards(pdf, y, summary) {
  const balance = Number(summary.balance) || 0
  const cards = [
    ['Receitas', summary.income, COLOR.success],
    ['Despesas', summary.expenses, COLOR.danger],
    ['Resultado', balance, balance < 0 ? COLOR.danger : COLOR.brand],
    ['Guardado', summary.savings, COLOR.savings],
  ]
  const gap = 8
  const width = (WIDTH + 24 - gap * 3) / 4
  cards.forEach(([label, value, color], index) => {
    const x = MARGIN - 12 + index * (width + gap)
    const text = toWinAnsi(money(value))
    let size = 14
    while (size > 7 && textWidth(text, size, true) > width - 24) size -= 0.5
    pdf.box(x, y, width, 54, { radius: 13, fill: COLOR.white, stroke: COLOR.line })
    pdf.text(label, x + 12, y + 20, { size: 9.5, color: COLOR.soft })
    pdf.encoded(text, x + 12, y + 39, { size, color, bold: true })
  })
  return y + 54
}

function heading(pdf, y, title, detail) {
  pdf.text(title, MARGIN, y, { size: 13, color: COLOR.text, bold: true })
  if (detail) pdf.text(detail, RIGHT, y, { size: 10, color: COLOR.soft, align: 'right' })
}

// Caixa branca com borda, como os cartões das telas. Devolve onde ela termina.
function card(pdf, y, height) {
  pdf.box(MARGIN - 12, y, WIDTH + 24, height, {
    radius: 14,
    fill: COLOR.white,
    stroke: COLOR.line,
  })
  return y + height
}

function paymentsSection(pdf, top, payments) {
  const y = top + 24
  if (!(payments.total > 0)) {
    const end = card(pdf, top, 54)
    heading(pdf, y, 'Contas do período')
    pdf.text('Nenhuma conta neste período.', MARGIN, y + 17, { size: 10, color: COLOR.soft })
    return end
  }
  const end = card(pdf, top, payments.overdue > 0 ? 100 : 84)
  heading(pdf, y, 'Contas do período', `${money(payments.total)} no total`)
  pdf.box(MARGIN, y + 10, WIDTH, 7, { radius: 3.5, fill: COLOR.track })
  const share = Math.min(1, Math.max(0, payments.paid / payments.total))
  if (share > 0) {
    pdf.box(MARGIN, y + 10, Math.max(7, WIDTH * share), 7, { radius: 3.5, fill: COLOR.brand })
  }
  const items = [
    ['Pago', payments.paid, COLOR.success],
    ['A pagar', payments.toPay, COLOR.warning],
    ['Falta confirmar', payments.toConfirm, COLOR.warning],
  ].filter(([label, value]) => value > 0 || label === 'Pago')
  items.forEach(([label, value, color], index) => {
    const x = MARGIN + (index * WIDTH) / 3
    pdf.text(label, x, y + 34, { size: 9.5, color: COLOR.soft })
    pdf.text(money(value), x, y + 48, { size: 11, color, bold: true })
  })
  // O atraso já faz parte de "A pagar"; ao lado, pareceria outra conta para somar.
  if (payments.overdue > 0) {
    pdf.text(`Do valor a pagar, ${money(payments.overdue)} em atraso.`, MARGIN, y + 65, {
      size: 10,
      color: COLOR.danger,
      bold: true,
    })
  }
  return end
}

function categoriesSection(pdf, top, categories) {
  const shown = categories.slice(0, categories.length > 8 ? 7 : 8)
  const rest = categories.slice(shown.length)
  const rows = shown.map((item) => ({ name: printable(item.categoryName) || 'Sem nome', ...item }))
  if (rest.length > 0) {
    rows.push({
      name: `Outras ${rest.length} categorias`,
      total: rest.reduce((sum, item) => sum + item.total, 0),
      sharePercent: rest.reduce((sum, item) => sum + item.sharePercent, 0),
      color: '#94a3b8',
    })
  }
  const end = card(pdf, top, 36 + rows.length * 19)
  heading(pdf, top + 24, 'Para onde foi o dinheiro')
  const bar = { x: MARGIN + 180, width: 190 }
  rows.forEach((item, index) => {
    const line = top + 44 + index * 19
    const filled = (bar.width * Math.min(100, item.sharePercent)) / 100
    pdf.encoded(wrapText(item.name, 172, 10)[0], MARGIN, line, { size: 10, color: COLOR.text })
    pdf.box(bar.x, line - 7, bar.width, 7, { radius: 3.5, fill: COLOR.subtle })
    pdf.box(bar.x, line - 7, Math.max(7, filled), 7, { radius: 3.5, fill: item.color })
    const style = { size: 10, align: 'right' }
    pdf.text(`${Math.round(item.sharePercent)}%`, MARGIN + 405, line, {
      ...style,
      color: COLOR.soft,
    })
    pdf.text(money(item.total), RIGHT, line, { ...style, color: COLOR.text, bold: true })
  })
  return end
}

const COLUMNS = { description: MARGIN + 64, status: MARGIN + 312 }
const DESCRIPTION_WIDTH = COLUMNS.status - COLUMNS.description - 12

function tableHeader(pdf, y) {
  pdf.box(MARGIN - 12, y, WIDTH + 24, 24, { radius: 8, fill: COLOR.subtle })
  const style = { size: 9.5, color: COLOR.soft, bold: true }
  pdf.text('Data', MARGIN, y + 15.5, style)
  pdf.text('Descrição', COLUMNS.description, y + 15.5, style)
  pdf.text('Situação', COLUMNS.status, y + 15.5, style)
  pdf.text('Valor', RIGHT, y + 15.5, { ...style, align: 'right' })
  return y + 24
}

function tableRow(pdf, y, row, lines) {
  pdf.text(row.date, MARGIN, y + 17, { size: 10, color: COLOR.soft })
  lines.forEach((line, index) => {
    pdf.encoded(line, COLUMNS.description, y + 17 + index * 13, {
      size: 11,
      color: COLOR.text,
      bold: true,
    })
  })
  const detailY = y + 17 + lines.length * 13
  pdf.encoded(wrapText(row.detail, DESCRIPTION_WIDTH, 9.5)[0], COLUMNS.description, detailY, {
    size: 9.5,
    color: COLOR.soft,
  })
  pdf.text(row.status, COLUMNS.status, y + 17, { size: 10, color: row.statusColor })

  const amount = toWinAnsi(row.amount)
  let size = 11
  while (size > 8 && textWidth(amount, size, true) > RIGHT - COLUMNS.status - 80) size -= 0.5
  pdf.encoded(amount, RIGHT, y + 17, { size, color: row.color, bold: true, align: 'right' })
}

function drawStatement({
  transactions,
  context,
  summary,
  categories,
  payments,
  title,
  note,
  generatedAt,
}) {
  const pdf = createPdf({ title: `Meu Real - ${title}` })
  pdf.addPage()
  header(pdf, { title, note, generatedAt })
  let y = summaryCards(pdf, 116, summary)
  if (payments) y = paymentsSection(pdf, y + 8, payments)
  if (categories.length > 0) y = categoriesSection(pdf, y + 8, categories)

  y += 28
  // Os cancelados aparecem na tabela, mas não entram nas somas.
  const cancelled = transactions.filter(({ paymentStatus }) => paymentStatus === CANCELLED).length
  const active = transactions.length - cancelled
  const count = [
    `${active} ${active === 1 ? 'lançamento' : 'lançamentos'}`,
    cancelled > 0 && `${cancelled} ${cancelled === 1 ? 'cancelado' : 'cancelados'}`,
  ]
  heading(pdf, y, 'Lançamentos', count.filter(Boolean).join(' · '))
  y += 10
  if (transactions.length === 0) {
    pdf.text('Nenhum lançamento neste período.', MARGIN, y + 12, { size: 10, color: COLOR.soft })
  } else {
    y = tableHeader(pdf, y)
  }

  // Nenhum corte silencioso: a tabela traz todos os lançamentos recebidos.
  for (const item of transactions) {
    const row = statementRow(item, context)
    const lines = wrapText(row.description, DESCRIPTION_WIDTH, 11, { bold: true, lines: 2 })
    const height = 27 + lines.length * 13
    if (y + height > BOTTOM) {
      pdf.addPage()
      const heading = wrapText(`Meu Real · ${title}`, WIDTH, 9.5)[0]
      pdf.encoded(heading, MARGIN, 34, { size: 9.5, color: COLOR.soft })
      y = tableHeader(pdf, 44)
    }
    tableRow(pdf, y, row, lines)
    y += height
    pdf.path(
      [
        [MARGIN, y],
        [RIGHT, y],
      ],
      { color: COLOR.line, width: 0.6 },
    )
  }

  const pages = pdf.pageCount()
  for (let index = 0; index < pages; index += 1) {
    pdf.setPage(index)
    const style = { size: 9.5, color: COLOR.soft }
    const line = PAGE.height - 28
    pdf.text('Compra no cartão conta no mês em que você paga.', MARGIN, line, style)
    pdf.text(`Página ${index + 1} de ${pages}`, RIGHT, line, { ...style, align: 'right' })
  }
  return pdf.build([COLOR.brandDark, COLOR.brandLight])
}

const MONTHS =
  'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(
    ' ',
  )
const lastDay = (month) =>
  `${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()}`

export function nextMonth(month) {
  const [year, number] = month.split('-').map(Number)
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`
}

export function monthRange(first, last = first) {
  return { from: `${first}-01`, to: lastDay(last) }
}

export function statementTitle({ from = '', to = '' } = {}) {
  if (!from && !to) return 'Relatório completo'
  if (!to) return `Relatório a partir de ${shortDate(from)}`
  if (!from) return `Relatório até ${shortDate(to)}`

  const [first, last] = [from.slice(0, 7), to.slice(0, 7)]
  if (from !== `${first}-01` || to !== lastDay(last)) {
    return `Relatório de ${shortDate(from)} a ${shortDate(to)}`
  }
  const name = (month) => MONTHS[Number(month.slice(5)) - 1]
  const end = `${name(last)} de ${last.slice(0, 4)}`
  if (first === last) return `Relatório de ${end}`
  const sameYear = first.slice(0, 4) === last.slice(0, 4)
  return `Relatório de ${name(first)}${sameYear ? '' : ` de ${first.slice(0, 4)}`} a ${end}`
}

export const statementFileName = ({ from = '', to = '' } = {}) =>
  `meu-real-${[from, to].filter(Boolean).join('-a-') || 'completo'}.pdf`

// As faturas são calculadas por mês, como em "Contas do mês" no Início. Num pedaço de mês não há
// como dividir a fatura, então o quadro não aparece.
function periodPayments({ from, to }, data) {
  if (!from || !to) return null
  const [first, last] = [from.slice(0, 7), to.slice(0, 7)]
  if (from > to || from !== `${first}-01` || to !== lastDay(last)) return null

  const cents = { total: 0, paid: 0, toPay: 0, overdue: 0, toConfirm: 0 }
  for (let month = first; month <= last; month = nextMonth(month)) {
    const overview = buildPaymentControlOverview({
      ...data,
      bounds: { start: `${month}-01`, end: lastDay(month) },
    })
    cents.total += moneyToCents(overview.committedAmount)
    cents.paid += moneyToCents(overview.paidAmount)
    cents.toPay += moneyToCents(overview.toPayAmount)
    cents.overdue += moneyToCents(overview.overdueAmount)
    cents.toConfirm += moneyToCents(overview.unknownAmount)
  }
  return Object.fromEntries(Object.entries(cents).map(([key, value]) => [key, value / 100]))
}

// `transactions` são os lançamentos que entram no relatório. As contas do período só aparecem
// sem filtros: elas consideram o mês inteiro, inclusive faturas de cartão.
export function buildStatementPdf({
  transactions = [],
  allTransactions = transactions,
  categories = [],
  creditCards = [],
  invoiceEvents = [],
  range = {},
  filters = '',
  title = '',
  now = new Date(),
  generatedAt = now,
  timeZone,
}) {
  return drawStatement({
    transactions,
    context: {
      now,
      statusIndex: buildPaymentStatusIndex({
        transactions: allTransactions,
        creditCards,
        invoiceEvents,
        now,
      }),
    },
    summary: summarizeTransactions(transactions),
    categories: categoryCompositionFromTransactions(transactions, categories),
    payments: filters
      ? null
      : periodPayments(range, { transactions: allTransactions, creditCards, invoiceEvents, now }),
    title: printable(title) || statementTitle(range),
    note: filters,
    generatedAt: new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone,
    })
      .format(generatedAt)
      .replace(', ', ' às '),
  })
}
