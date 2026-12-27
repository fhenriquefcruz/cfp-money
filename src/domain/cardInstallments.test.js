import {
  buildCardInstallments,
  findInvalidInstallment,
  previewCardInstallments,
  summarizeCardInstallments,
} from './cardInstallments'
import { buildCreditCardCenter } from './creditCardCenter'
import {
  buildPaymentControlOverview,
  canToggleTransactionPayment,
  ensureTransactionPaymentDefaults,
} from './paymentControl'
import { summarizeCardLinks } from './cardLinkageSummary'
import { describeSavedPurchase, getTransactionLedgerDate } from './transactionDates'

const card = { id: 'card', name: 'Cartão', last4: '1234', closingDay: 5, dueDay: 31 }
const purchase = { totalAmount: 100, purchaseDate: '2026-12-10', card, groupId: 'group' }
const saved = (options) =>
  buildCardInstallments({ ...purchase, ...options }).map((item, index) => ({
    ...ensureTransactionPaymentDefaults(item),
    id: `p${index + 1}`,
  }))

test('sugere valores e datas mensais sem perder centavos nem pular meses curtos', () => {
  const items = buildCardInstallments({ ...purchase, installments: 3 })
  expect(items.map(({ amount, date, dueDate }) => [amount, date, dueDate])).toEqual([
    [33.34, '2027-01-31', '2027-01-31'],
    [33.33, '2027-02-28', '2027-02-28'],
    [33.33, '2027-03-31', '2027-03-31'],
  ])
  expect(items[0]).toMatchObject({ purchaseDate: '2026-12-10', installmentOf: 3 })
  expect(items[0]).not.toHaveProperty('invoiceMonth')
})

test('compra à vista vira uma única despesa, sem série', () => {
  const [item, ...rest] = buildCardInstallments({ ...purchase, firstDueDate: '2026-12-20' })
  expect(rest).toEqual([])
  expect(item).toMatchObject({ amount: 100, date: '2026-12-20', cardMode: 'direct' })
  expect(item).not.toHaveProperty('installmentGroupId')
})

test('prévia fica vazia com dados insuficientes ou valor menor que as parcelas', () => {
  expect(previewCardInstallments({ ...purchase, card: undefined })).toEqual([])
  expect(previewCardInstallments({ ...purchase, installments: 49 })).toEqual([])
  expect(previewCardInstallments({ ...purchase, totalAmount: 0 })).toEqual([])
  expect(previewCardInstallments({ ...purchase, totalAmount: 0.02, installments: 3 })).toEqual([])
  expect(previewCardInstallments({ ...purchase, installments: 48 })).toHaveLength(48)
})

test('aponta a primeira parcela inválida', () => {
  const items = [
    { amount: 1, dueDate: '2026-12-10' },
    { amount: 1, dueDate: '' },
  ]
  expect(findInvalidInstallment(items.slice(0, 1), '2026-12-10')).toBe('')
  expect(findInvalidInstallment(items, '2026-12-10')).toMatch('parcela 2')
})

test('parcela é despesa do mês do pagamento, paga sozinha e fora da fatura', () => {
  const [first, second] = saved({ installments: 2 })
  expect(getTransactionLedgerDate(first)).toBe('2027-01-31')
  expect(first).toMatchObject({ paymentStatus: 'pending', isPaid: false })
  expect(canToggleTransactionPayment(first)).toBe(true)

  const options = {
    transactions: [first, second],
    creditCards: [card],
    now: new Date(2027, 0, 28),
  }
  const center = buildCreditCardCenter({ ...options, selectedMonth: '2027-01' })
  expect(center.selectedTotal).toBe(0)
  expect(center.futureCommitmentTotal).toBe(0)

  const overview = buildPaymentControlOverview({
    ...options,
    bounds: { start: '2027-01-01', end: '2027-01-31' },
  })
  expect(overview.pendingAmount).toBe(50)
})

test('compra antiga continua na fatura e não é contada duas vezes', () => {
  const old = { ...saved()[0], id: 'old', cardMode: undefined, invoiceMonth: '2027-01' }
  const [direct] = saved()
  const transactions = [old, direct]
  const center = buildCreditCardCenter({
    transactions,
    creditCards: [card],
    selectedMonth: '2027-01',
  })
  expect(center.selectedTransactions.map((item) => item.id)).toEqual(['old'])
  expect(summarizeCardInstallments(transactions, '2027-01').items).toEqual([direct])
})

test('parcela de cartão removido não vira sugestão de conciliação', () => {
  const [direct] = saved()
  const center = buildCreditCardCenter({
    transactions: [{ ...direct, cardId: 'removed' }],
    creditCards: [card],
    selectedMonth: '2027-01',
  })
  expect(center.reconciledPurchaseCount).toBe(0)
  expect(center.unlinkedPurchaseCount).toBe(0)
})

test('resume pagas, pendentes, futuras e canceladas por cartão', () => {
  const [first, second, third] = saved({ installments: 3 })
  const transactions = [
    { ...first, paymentStatus: 'paid', isPaid: true },
    { ...second, dueDate: '2027-01-10' },
    third,
    { ...third, id: 'cancelled', paymentStatus: 'cancelled' },
    { ...third, id: 'other', cardId: 'other' },
  ]
  const summary = summarizeCardInstallments(transactions, '2027-01', 'card')
  expect(summary).toMatchObject({
    total: 66.67,
    paid: 33.34,
    remaining: 33.33,
    futureCount: 1,
    futureTotal: 33.33,
    futureRemaining: 33.33,
  })
  expect(summary.items.map((item) => item.id)).toEqual(['p2', 'p1'])
  expect(summary.totalFor('2027-03')).toBe(33.33)
  expect(summarizeCardInstallments(transactions, '2027-03').total).toBe(66.66)
})

test('cartão sem cadastro: conta no mês do pagamento e não vira pendência de vínculo', () => {
  const [item] = saved({ card: { id: '', name: 'Cartão da Ana' }, firstDueDate: '2027-01-10' })
  expect(item).toMatchObject({ cardId: '', cardName: 'Cartão da Ana', purchaseDate: '2026-12-10' })
  expect(getTransactionLedgerDate(item)).toBe('2027-01-10')
  expect(canToggleTransactionPayment(item)).toBe(true)
  expect(summarizeCardLinks({ transactions: [item] }).unlinked).toBe(0)
  expect(summarizeCardInstallments([item], '2027-01').total).toBe(100)
  expect(
    buildCreditCardCenter({ transactions: [item], selectedMonth: '2027-01' }).unlinkedPurchaseCount,
  ).toBe(0)
  expect(describeSavedPurchase(item)).toBe('Está em janeiro de 2027, com pagamento em 10/01/2027.')
})
