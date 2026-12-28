// Relatório em PDF do Meu Real. O app e a API de leitura usam este mesmo desenho.
import { PAGE, createPdf, toWinAnsi, textWidth, wrapText } from '../utils/pdfWriter'
import { accountSettlementState } from './accountTransactions'
import { categoryCompositionFromTransactions } from './categoryComposition'
import { isStructuredCreditTransaction } from './creditCardCenter'
import { summarizeTransactions } from './finance'
import { buildPaymentControlOverview } from './paymentControl'
import { getTransactionLedgerDate } from './transactionDates'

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
  danger: '#b0473f',
  warning: '#7a5421',
  white: '#ffffff',
}
const MARGIN = 36
const WIDTH = PAGE.width - MARGIN * 2
const RIGHT = PAGE.width - MARGIN
const BOTTOM = PAGE.height - 52

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (value) => currency.format(Number(value) || 0)
const shortDate = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '-')

const METHODS = {
  pix: 'Pix',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  cash: 'Dinheiro',
  transfer: 'Transferência',
  boleto: 'Boleto',
}

function settlement(item) {
  if (item.isSavings) return item.savingsMovement === 'withdrawal' ? 'Retirada' : 'Guardado'
  const state = accountSettlementState(item)
  const income = item.type === 'income'
  if (state === 'confirmed') return income ? 'Recebido' : 'Pago'
  if (state === 'pending') return income ? 'A receber' : 'A pagar'
  if (state === 'partial') return 'Parcial'
  if (state === 'cancelled') return 'Cancelado'
  // O pagamento destas fica na fatura, não na compra.
  return isStructuredCreditTransaction(item) ? 'Na fatura' : 'A confirmar'
}

export function statementRow(item) {
  const income = item.type === 'income' && !item.isSavings
  const cancelled = item.paymentStatus === 'cancelled'
  const installment =
    item.isInstallment && item.installmentNum && item.installmentOf
      ? ` (${item.installmentNum}/${item.installmentOf})`
      : ''
  const kind = item.isSavings ? 'Reserva' : income ? 'Receita' : 'Despesa'
  return {
    date: shortDate(getTransactionLedgerDate(item)),
    description: `${item.description || kind}${installment}`,
    detail: [item.categoryName || kind, METHODS[item.paymentMethod] || item.paymentMethod]
      .filter(Boolean)
      .join(' · '),
    status: settlement(item),
    amount: `${income ? '+' : ''}${money(item.amount)}`,
    color: cancelled
      ? COLOR.soft
      : income
        ? COLOR.success
        : item.isSavings
          ? COLOR.brand
          : COLOR.text,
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
  pdf.text('Meu Real', left, 57, { size: 10, color: COLOR.white, bold: true })
  pdf.encoded(wrapText(title, WIDTH - 72, 17, { bold: true })[0], left, 77, {
    size: 17,
    color: COLOR.white,
    bold: true,
  })
  pdf.encoded(
    wrapText([`Gerado em ${generatedAt}`, note].filter(Boolean).join(' · '), WIDTH - 72, 8)[0],
    left,
    91,
    {
      size: 8,
      color: COLOR.white,
    },
  )
}

function summaryCards(pdf, y, summary) {
  const balance = Number(summary.balance) || 0
  const cards = [
    ['Receitas', summary.income, COLOR.success],
    ['Despesas', summary.expenses, COLOR.text],
    ['Resultado', balance, balance < 0 ? COLOR.danger : COLOR.brand],
    ['Guardado', summary.savings, COLOR.text],
  ]
  const gap = 8
  const width = (WIDTH + 24 - gap * 3) / 4
  cards.forEach(([label, value, color], index) => {
    const x = MARGIN - 12 + index * (width + gap)
    const text = toWinAnsi(money(value))
    let size = 14
    while (size > 7 && textWidth(text, size, true) > width - 24) size -= 0.5
    pdf.box(x, y, width, 54, { radius: 13, fill: COLOR.white, stroke: COLOR.line })
    pdf.text(label, x + 12, y + 20, { size: 8.5, color: COLOR.soft })
    pdf.encoded(text, x + 12, y + 39, { size, color, bold: true })
  })
  return y + 54
}

function heading(pdf, y, title, detail) {
  pdf.text(title, MARGIN, y, { size: 12, color: COLOR.text, bold: true })
  if (detail) pdf.text(detail, RIGHT, y, { size: 8.5, color: COLOR.soft, align: 'right' })
}

function paymentsSection(pdf, y, payments) {
  heading(pdf, y, 'Contas do período', `${money(payments.total)} no total`)
  pdf.box(MARGIN, y + 11, WIDTH, 7, { radius: 3.5, fill: COLOR.track })
  const share = payments.total > 0 ? Math.min(1, Math.max(0, payments.paid / payments.total)) : 0
  if (share > 0) {
    pdf.box(MARGIN, y + 11, Math.max(7, WIDTH * share), 7, { radius: 3.5, fill: COLOR.brand })
  }
  const items = [
    ['Pago', payments.paid, COLOR.text],
    ['Falta pagar', payments.toPay, COLOR.text],
    ['Em atraso', payments.overdue, payments.overdue > 0 ? COLOR.danger : COLOR.text],
    ['A confirmar', payments.toConfirm, payments.toConfirm > 0 ? COLOR.warning : COLOR.text],
  ]
  items.forEach(([label, value, color], index) => {
    const x = MARGIN + (index * WIDTH) / 4
    pdf.text(label, x, y + 34, { size: 8, color: COLOR.soft })
    pdf.text(money(value), x, y + 46, { size: 10, color, bold: true })
  })
  return y + 46
}

function categoriesSection(pdf, y, categories) {
  const shown = categories.slice(0, categories.length > 8 ? 7 : 8)
  const rest = categories.slice(shown.length)
  const rows = shown.map((item) => ({ name: item.categoryName, ...item }))
  if (rest.length > 0) {
    rows.push({
      name: `Outras ${rest.length} categorias`,
      total: rest.reduce((sum, item) => sum + item.total, 0),
      sharePercent: rest.reduce((sum, item) => sum + item.sharePercent, 0),
      color: '#94a3b8',
    })
  }
  heading(pdf, y, 'Para onde foi o dinheiro')
  rows.forEach((item, index) => {
    const line = y + 22 + index * 17
    pdf.encoded(wrapText(item.name, 140, 9)[0], MARGIN, line, { size: 9, color: COLOR.text })
    pdf.box(MARGIN + 150, line - 6.5, 220, 6, { radius: 3, fill: COLOR.subtle })
    pdf.box(
      MARGIN + 150,
      line - 6.5,
      Math.max(6, (220 * Math.min(100, item.sharePercent)) / 100),
      6,
      {
        radius: 3,
        fill: item.color || COLOR.brandLight,
      },
    )
    pdf.text(`${Math.round(item.sharePercent)}%`, MARGIN + 402, line, {
      size: 9,
      color: COLOR.soft,
      align: 'right',
    })
    pdf.text(money(item.total), RIGHT, line, {
      size: 9,
      color: COLOR.text,
      bold: true,
      align: 'right',
    })
  })
  return y + 22 + (rows.length - 1) * 17
}

const COLUMNS = { description: MARGIN + 66, status: MARGIN + 352 }

function tableHeader(pdf, y) {
  pdf.box(MARGIN - 12, y, WIDTH + 24, 22, { radius: 8, fill: COLOR.subtle })
  const style = { size: 8.5, color: COLOR.soft, bold: true }
  pdf.text('Data', MARGIN, y + 14.5, style)
  pdf.text('Descrição', COLUMNS.description, y + 14.5, style)
  pdf.text('Situação', COLUMNS.status, y + 14.5, style)
  pdf.text('Valor', RIGHT, y + 14.5, { ...style, align: 'right' })
  return y + 22
}

function drawStatement({
  transactions = [],
  summary = {},
  categories = [],
  payments = null,
  title,
  note,
  generatedAt,
}) {
  const pdf = createPdf({ title: `Meu Real - ${title}` })
  pdf.addPage()
  header(pdf, { title, note, generatedAt })
  let y = summaryCards(pdf, 118, summary)
  if (payments) y = paymentsSection(pdf, y + 32, payments)
  if (categories.length > 0) y = categoriesSection(pdf, y + 34, categories)

  y += 34
  const total = transactions.length
  heading(pdf, y, 'Lançamentos', `${total} ${total === 1 ? 'lançamento' : 'lançamentos'}`)
  y += 9
  if (total === 0) {
    pdf.text('Nenhum lançamento neste período.', MARGIN, y + 16, { size: 9, color: COLOR.soft })
  } else {
    y = tableHeader(pdf, y)
  }

  // Nenhum corte silencioso: a tabela traz todos os lançamentos recebidos.
  for (const item of transactions) {
    const row = statementRow(item)
    const lines = wrapText(row.description, 272, 9.5, { bold: true, lines: 2 })
    const height = 20 + lines.length * 11
    if (y + height > BOTTOM) {
      pdf.addPage()
      y = tableHeader(pdf, 36)
    }
    pdf.text(row.date, MARGIN, y + 15, { size: 9, color: COLOR.soft })
    lines.forEach((line, index) => {
      pdf.encoded(line, COLUMNS.description, y + 15 + index * 11, {
        size: 9.5,
        color: COLOR.text,
        bold: true,
      })
    })
    pdf.encoded(
      wrapText(row.detail, 272, 8)[0],
      COLUMNS.description,
      y + 15 + lines.length * 11 - 1,
      {
        size: 8,
        color: COLOR.soft,
      },
    )
    pdf.text(row.status, COLUMNS.status, y + 15, { size: 9, color: COLOR.soft })
    pdf.text(row.amount, RIGHT, y + 15, { size: 9.5, color: row.color, bold: true, align: 'right' })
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
    const style = { size: 8, color: COLOR.soft }
    pdf.text('Compra no cartão conta no mês em que você paga.', MARGIN, PAGE.height - 28, style)
    pdf.text(`Página ${index + 1} de ${pages}`, RIGHT, PAGE.height - 28, {
      ...style,
      align: 'right',
    })
  }
  return pdf.build([COLOR.brandDark, COLOR.brandLight])
}

const MONTHS =
  'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(
    ' ',
  )
const lastDay = (month) =>
  `${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()}`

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
  let payments = null
  if (!filters && range.from && range.to) {
    const overview = buildPaymentControlOverview({
      transactions: allTransactions,
      creditCards,
      invoiceEvents,
      bounds: { start: range.from, end: range.to },
      now,
    })
    payments = {
      total: overview.committedAmount,
      paid: overview.paidAmount,
      toPay: overview.toPayAmount,
      overdue: overview.overdueAmount,
      toConfirm: overview.unknownAmount,
    }
  }

  return drawStatement({
    transactions,
    summary: summarizeTransactions(transactions),
    categories: categoryCompositionFromTransactions(transactions, categories),
    payments,
    title: title || statementTitle(range),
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
