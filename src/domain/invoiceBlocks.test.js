import { expect, test } from 'vitest'
import { buildInvoiceBlocks } from './invoiceBlocks'

const invoice = (id, remainingAmount, dueDate, paidAmount = 0) => ({
  card: { id, name: id },
  total: remainingAmount + paidAmount,
  dates: { dueDate },
  lifecycle: { remainingAmount, paidAmount },
})
const direct = (id, cardId, amount, dueDate, extra = {}) => ({
  id,
  type: 'expense',
  cardMode: 'direct',
  cardId,
  amount,
  dueDate,
  paymentStatus: 'pending',
  ...extra,
})

test('soma fatura e parcelas de cada cartão e ordena pelo próximo vencimento', () => {
  const blocks = buildInvoiceBlocks({
    month: '2026-12',
    today: '2026-12-10',
    invoices: [
      invoice('pago', 0, '2026-12-01', 80),
      invoice('depois', 100, '2026-12-20'),
      invoice('antes', 50.1, '2026-12-15'),
    ],
    transactions: [
      direct('a', 'antes', 20.2, '2026-12-05'),
      direct('b', 'antes', 30, '2026-12-03', { paymentStatus: 'paid' }),
      direct('c', 'antes', 999, '2027-01-05'),
    ],
  })

  expect(blocks.map((block) => block.id)).toEqual(['antes', 'depois', 'pago'])
  expect(blocks[0]).toMatchObject({
    remaining: 70.3,
    paid: 30,
    total: 100.3,
    late: 20.2,
    dueDate: '2026-12-05',
  })
  expect(blocks[1].late).toBe(0)
  expect(blocks[2]).toMatchObject({ remaining: 0, late: 0, paid: 80, dueDate: '' })
})

test('compra sem informação de pagamento fica a confirmar, não em atraso', () => {
  const [block] = buildInvoiceBlocks({
    month: '2026-12',
    today: '2026-12-10',
    transactions: [direct('a', '', 40, '2026-12-05', { paymentStatus: 'unknown' })],
  })

  expect(block).toMatchObject({ remaining: 40, late: 0, dueDate: '2026-12-05' })
})

test('compra em cartão sem cadastro não some do mês', () => {
  const blocks = buildInvoiceBlocks({
    month: '2026-12',
    invoices: [invoice('meu', 0, '2026-12-10')],
    transactions: [
      direct('a', '', 40, '2026-12-08', { cardName: 'Cartão da Ana' }),
      direct('b', 'apagado', 10, '2026-12-09'),
    ],
  })

  expect(blocks.map((block) => [block.id, block.remaining])).toEqual([
    ['outros', 50],
    ['meu', 0],
  ])
})
