import {
  buildCreditTransaction,
  buildInstallmentTransactions,
  calculateInvoiceSchedule,
  normalizeCreditCard,
  splitInstallmentAmounts,
  invoiceMonthOf,
  paymentDay,
} from './creditCards'

const card = {
  id: 'nubank',
  name: 'Nubank',
  last4: '1234',
  closingDay: 24,
  dueDay: 1,
}

test('compra antes do fechamento entra na próxima data de vencimento correspondente', () => {
  expect(calculateInvoiceSchedule('2026-07-10', card)).toEqual({
    purchaseDate: '2026-07-10',
    closingDate: '2026-07-24',
    dueDate: '2026-08-01',
    invoiceMonth: '2026-08',
  })
})

test('compra após o fechamento vai para a fatura seguinte', () => {
  expect(calculateInvoiceSchedule('2026-07-25', card)).toEqual({
    purchaseDate: '2026-07-25',
    closingDate: '2026-08-24',
    dueDate: '2026-09-01',
    invoiceMonth: '2026-09',
  })
})

test('respeita vencimento no mesmo mês quando é posterior ao fechamento', () => {
  expect(
    calculateInvoiceSchedule('2026-07-01', {
      closingDay: 3,
      dueDay: 10,
    }),
  ).toMatchObject({
    closingDate: '2026-07-03',
    dueDate: '2026-07-10',
  })
})

test('divide centavos sem alterar o valor total', () => {
  const amounts = splitInstallmentAmounts(100, 3)
  expect(amounts).toEqual([33.34, 33.33, 33.33])
  expect(amounts.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(100, 2)
})

test('cria transação simples com data contábil igual ao vencimento', () => {
  const transaction = buildCreditTransaction({
    baseData: {
      description: 'Mercado',
      categoryId: 'food',
    },
    totalAmount: 250,
    purchaseDate: '2026-07-10',
    card,
  })

  expect(transaction).toMatchObject({
    amount: 250,
    date: '2026-08-01',
    purchaseDate: '2026-07-10',
    invoiceMonth: '2026-08',
    cardId: 'nubank',
    isCreditPurchase: true,
  })
})

test('cria parcelas em faturas mensais consecutivas', () => {
  const items = buildInstallmentTransactions({
    baseData: {
      description: 'Notebook',
      categoryId: 'education',
    },
    totalAmount: 1200,
    installments: 3,
    purchaseDate: '2026-07-25',
    card,
    groupId: 'group-1',
  })

  expect(items).toHaveLength(3)
  expect(items.map((item) => item.date)).toEqual(['2026-09-01', '2026-10-01', '2026-11-01'])
  expect(items.map((item) => item.amount)).toEqual([400, 400, 400])
  expect(items[0]).toMatchObject({
    installmentNum: 1,
    installmentOf: 3,
    installmentGroupId: 'group-1',
    originalPurchaseDate: '2026-07-25',
  })
})

test('respeita o primeiro vencimento informado e distribui a bicicleta pelos três meses', () => {
  const items = buildInstallmentTransactions({
    baseData: { description: 'Bicicleta', categoryId: 'transport' },
    totalAmount: 900,
    installments: 3,
    purchaseDate: '2026-12-01',
    firstDueDate: '2026-12-05',
    card: { ...card, dueDay: 5 },
  })

  expect(
    items.map(({ date, dueDate, invoiceMonth, amount }) => ({
      date,
      dueDate,
      invoiceMonth,
      amount,
    })),
  ).toEqual([
    { date: '2026-12-05', dueDate: '2026-12-05', invoiceMonth: '2026-12', amount: 300 },
    { date: '2027-01-05', dueDate: '2027-01-05', invoiceMonth: '2027-01', amount: 300 },
    { date: '2027-02-05', dueDate: '2027-02-05', invoiceMonth: '2027-02', amount: 300 },
  ])
  expect(items.reduce((sum, item) => sum + item.amount, 0)).toBe(900)
})

test('normaliza limite opcional sem permitir valor negativo', () => {
  expect(normalizeCreditCard({ ...card, limit: '8500.50' })).toMatchObject({
    limit: 8500.5,
  })

  expect(normalizeCreditCard({ ...card, limit: -100 })).toMatchObject({
    limit: 0,
  })

  expect(normalizeCreditCard({ ...card, limit: '' })).toMatchObject({
    limit: 0,
  })
})

test.each([
  ['2026-07-10', 12, '2026-07-12'],
  ['2026-07-12', 12, '2026-08-12'],
  ['2026-07-31', 1, '2026-08-01'],
  ['2026-01-31', 31, '2026-02-28'],
])('sem fechamento, compra em %s com pagamento no dia %i vai para %s', (date, dueDay, expected) => {
  expect(calculateInvoiceSchedule(date, { name: 'Inter', dueDay }).dueDate).toBe(expected)
})

test('os dias do cartão são opcionais', () => {
  expect(normalizeCreditCard({ name: 'Inter', closingDay: '', dueDay: '' })).toMatchObject({
    closingDay: null,
    dueDay: null,
  })
})

test('mudar o dia de um cartão antigo vale para as próximas compras e não mexe nas faturas', () => {
  const antigo = { id: 'a', name: 'Antigo', closingDay: 5, dueDay: 12 }
  const novoDia = normalizeCreditCard({ ...antigo, payDay: 3 })
  expect(novoDia).toMatchObject({ closingDay: 5, dueDay: 12, payDay: 3 })
  expect(paymentDay(novoDia)).toBe(3)
  expect(invoiceMonthOf('2026-12-07', novoDia)).toBe(invoiceMonthOf('2026-12-07', antigo))
  expect(calculateInvoiceSchedule('2026-12-07', novoDia).dueDate).toBe('2027-02-03')

  const semDia = normalizeCreditCard({ ...antigo, payDay: 0 })
  expect(paymentDay(semDia)).toBeNull()
  expect(invoiceMonthOf('2026-12-07', semDia)).toBe('2027-01')
  expect(normalizeCreditCard(antigo)).not.toHaveProperty('payDay')
})
