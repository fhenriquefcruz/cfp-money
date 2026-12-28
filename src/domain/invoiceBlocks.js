import { PAYMENT_STATUS, getTransactionPaymentStatus } from './paymentControl'
import { isDirectCardInstallment, summarizeCardInstallments } from './cardInstallments'

const cents = (value) => Math.round((Number(value) || 0) * 100)
const add = (first, second) => (cents(first) + cents(second)) / 100

// Um bloco por cartão: a fatura e as compras com data própria, no mesmo valor a pagar.
// Compras de cartão sem cadastro ficam em "Outros cartões", para a soma fechar com o total do mês.
export function buildInvoiceBlocks({ invoices = [], transactions = [], month = '', today = '' }) {
  const known = new Set(invoices.map((invoice) => invoice.card.id))
  const blocks = invoices.map((invoice) =>
    describe(invoice, summarizeCardInstallments(transactions, month, invoice.card.id), today),
  )

  const others = summarizeCardInstallments(
    transactions.filter((item) => isDirectCardInstallment(item) && !known.has(item.cardId)),
    month,
  )
  if (others.items.length > 0) blocks.push(describe(null, others, today))

  // Primeiro o que falta pagar, pela data; o que não tem pendência fica no fim, na ordem original.
  return blocks.sort((first, second) => {
    if (first.dueDate && second.dueDate) return first.dueDate.localeCompare(second.dueDate)
    return Number(Boolean(second.dueDate)) - Number(Boolean(first.dueDate))
  })
}

function describe(invoice, installments, today) {
  const invoiceRemaining = invoice?.lifecycle.remainingAmount || 0
  const pending = installments.items
    .filter((item) => item.paymentStatus !== 'paid' && item.isPaid !== true)
    .map((item) => ({
      amount: item.amount,
      dueDate: item.dueDate,
      toConfirm: getTransactionPaymentStatus(item) === PAYMENT_STATUS.UNKNOWN,
    }))
  if (invoiceRemaining > 0) {
    pending.push({ amount: invoiceRemaining, dueDate: invoice.dates.dueDate })
  }

  return {
    id: invoice?.card.id || 'outros',
    invoice,
    installments,
    remaining: add(invoiceRemaining, installments.remaining),
    total: add(invoice?.total, installments.total),
    paid: add(invoice?.lifecycle.paidAmount, installments.paid),
    // Só o que passou da data e não está "a confirmar"; o restante do mês não está em atraso.
    late: pending
      .filter((item) => item.dueDate < today && !item.toConfirm)
      .reduce((sum, item) => add(sum, item.amount), 0),
    dueDate: pending.map((item) => item.dueDate).sort()[0] || '',
  }
}
