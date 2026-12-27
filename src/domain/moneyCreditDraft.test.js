import { buildMoneyCreditDraft } from './moneyCreditDraft'

const categories = [
  {
    id: 'food',
    name: 'Alimentação',
    type: 'expense',
    color: '#f97316',
    icon: '🍔',
  },
  {
    id: 'education',
    name: 'Educação',
    type: 'expense',
    color: '#06b6d4',
    icon: '📚',
  },
]

const cards = [
  {
    id: 'nubank',
    name: 'Nubank',
    last4: '1234',
    closingDay: 24,
    dueDay: 1,
    active: true,
  },
  {
    id: 'inter',
    name: 'Inter',
    last4: '9876',
    closingDay: 10,
    dueDay: 17,
    active: true,
  },
]

const now = new Date(2026, 6, 26, 12)

test('identifica cartão, parcelas e primeira fatura', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 600 no Nubank em 3 vezes no mercado ontem',
    categories,
    creditCards: cards,
    transactions: [],
    now,
  })

  expect(response).toMatchObject({
    type: 'credit_transaction_draft',
    draft: {
      amount: 600,
      categoryId: 'food',
      purchaseDate: '2026-07-25',
      cardId: 'nubank',
      installments: 3,
      paymentMethod: 'credit_card',
    },
  })
  expect(response.missingFields).toEqual([])
})

test('entende a primeira parcela descrita em texto e preserva os meses seguintes', () => {
  const response = buildMoneyCreditDraft({
    message:
      'Comprei uma bicicleta por R$ 900 no Nubank em 3 vezes. A primeira vence dia 5 de dezembro, a segunda 5 de janeiro e a última 5 de fevereiro',
    categories,
    creditCards: cards,
    transactions: [],
    now: new Date(2026, 11, 3, 12),
  })

  expect(response.draft).toMatchObject({
    amount: 900,
    purchaseDate: '2026-12-03',
    firstDueDate: '2026-12-05',
    installments: 3,
    cardId: 'nubank',
  })
})

test('seleciona automaticamente quando existe apenas um cartão ativo', () => {
  const response = buildMoneyCreditDraft({
    message: 'Paguei 180 no cartão no dentista hoje',
    categories: [
      ...categories,
      {
        id: 'health',
        name: 'Saúde',
        type: 'expense',
        color: '#10b981',
        icon: '❤️',
      },
    ],
    creditCards: [cards[0]],
    transactions: [],
    now,
  })

  expect(response.draft.cardId).toBe('nubank')
  expect(response.draft.installments).toBe(1)
})

test('sem cartão cadastrado, pede só o dia do pagamento', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 300 no cartão no mercado',
    categories,
    creditCards: [],
    transactions: [],
    now,
  })

  expect(response.type).toBe('credit_transaction_draft')
  expect(response.missingFields).toEqual(['firstDueDate'])
  expect(response.warnings[0]).toBe('Informe quando você vai pagar esta compra.')
})

test.each([
  ['Comprei 250 no cartão da Ana no mercado, vou pagar dia 10', 'Cartão da Ana', '2026-08-10'],
  ['gastei 250 no mercado no cartão do meu pai e pago dia 30', 'Cartão do meu pai', '2026-07-30'],
  ['250 no mercado cartão de crédito da ana pagamento em 15/01', 'Cartão da ana', '2027-01-15'],
  [
    'Comprei 250 no mercado no cartão Nubank da Ana, pago 5 de setembro',
    'Cartão Nubank da Ana',
    '2026-09-05',
  ],
  [
    'No cartão da Ana 250 de mercado, vou pagar dia 28 do mês que vem',
    'Cartão da Ana',
    '2026-08-28',
  ],
])('cartão de outra pessoa não usa o cartão cadastrado: %s', (message, cardName, firstDueDate) => {
  const response = buildMoneyCreditDraft({
    message,
    categories,
    creditCards: [cards[0]],
    transactions: [],
    now,
  })

  expect(response.draft).toMatchObject({
    amount: 250,
    categoryId: 'food',
    purchaseDate: '2026-07-26',
    cardId: '',
    cardName,
    firstDueDate,
  })
  expect(response.missingFields).toEqual([])
})

test('"cartão do Nubank" continua sendo o cartão cadastrado', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 90 no cartão do Nubank no mercado',
    categories,
    creditCards: cards,
    transactions: [],
    now,
  })

  expect(response.draft).toMatchObject({ cardId: 'nubank', cardName: 'Nubank', firstDueDate: '' })
})

test('não escolhe cartão arbitrariamente quando há mais de um', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 300 no cartão no mercado',
    categories,
    creditCards: cards,
    transactions: [],
    now,
  })

  expect(response.draft.cardId).toBe('')
  expect(response.missingFields).toContain('firstDueDate')
  expect(response.warnings[0]).toContain('Selecione um')
})

test('mantém quantidade de parcelas pendente quando não informada', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 900 parcelado no Nubank em educação',
    categories,
    creditCards: cards,
    transactions: [],
    now,
  })

  expect(response.draft.installments).toBe('')
  expect(response.missingFields).toContain('installments')
})

test('ignora mensagens que não envolvem cartão', () => {
  expect(
    buildMoneyCreditDraft({
      message: 'Paguei 80 por Pix no mercado',
      categories,
      creditCards: cards,
      transactions: [],
      now,
    }),
  ).toBeNull()
})

test('avisa sobre possível compra duplicada', () => {
  const response = buildMoneyCreditDraft({
    message: 'Comprei 600 no Nubank em 3 vezes no mercado ontem',
    categories,
    creditCards: cards,
    transactions: [
      {
        isCreditPurchase: true,
        cardId: 'nubank',
        originalPurchaseDate: '2026-07-25',
        originalAmount: 600,
        categoryId: 'food',
      },
    ],
    now,
  })

  expect(response.warnings.some((warning) => warning.includes('duplicidade'))).toBe(true)
})
