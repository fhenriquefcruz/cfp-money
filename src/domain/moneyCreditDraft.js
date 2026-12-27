import { buildMoneyTransactionDraft, normalizeMoneyCommand } from './moneyTransactionDraft'

const MONTHS =
  'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro'
const NAMED_DATE = `(\\d{1,2})\\s+de\\s+(${MONTHS})(?:\\s+de\\s+(\\d{4}))?`
const NUMERIC_DATE = '(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?'
const PAY = '\\b(?:pagar|pago|paga|pagamento)(?:\\s+(?:so|no|em|para|pro))*\\s+'

const isoDate = (year, month, day) =>
  [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')

function parseFirstDueDate(message, purchaseDate) {
  const duePhrase = message.match(/\b(?:primeir[ao]|vencimento|vence|vencera|fatura)\b.{0,45}/)
  if (!duePhrase) return ''

  const named = duePhrase[0].match(`\\b${NAMED_DATE}\\b`)
  const numeric = !named && duePhrase[0].match(`\\b${NUMERIC_DATE}\\b`)
  if (!named && !numeric) return ''

  const day = Number((named || numeric)[1])
  const month = named ? MONTHS.split('|').indexOf(named[2]) + 1 : Number(numeric[2])
  const explicitYear = named ? named[3] : numeric[3]
  const [purchaseYear, purchaseMonth, purchaseDay] = purchaseDate.split('-').map(Number)
  let year = explicitYear ? Number(explicitYear) : purchaseYear
  if (year < 100) year += 2000
  if (!explicitYear && (month < purchaseMonth || (month === purchaseMonth && day < purchaseDay))) {
    year += 1
  }

  const candidate = new Date(year, month - 1, day)
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return ''
  }

  return isoDate(year, month, day)
}

const PAY_DATE = `${PAY}(?:dia\\s+)?(?:${NUMERIC_DATE}|${NAMED_DATE})\\b`
const PAY_DAY = `${PAY}dia\\s+(\\d{1,2})\\b(\\s+(?:do\\s+)?(?:proximo mes|mes que vem))?`

// "vou pagar dia 10": sem o mês, vale o próximo dia 10 a partir da compra.
function parsePaymentDay(message, purchaseDate) {
  const [, day, nextMonth] = message.match(PAY_DAY) || []
  if (!day || Number(day) < 1 || Number(day) > 31) return ''
  const [year, month, purchaseDay] = purchaseDate.split('-').map(Number)
  const offset = nextMonth || Number(day) < purchaseDay ? 1 : 0
  const lastDay = new Date(year, month + offset, 0).getDate()
  const date = new Date(year, month - 1 + offset, Math.min(Number(day), lastDay))
  return isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

const CARD_OWNER =
  /\bcart[ãa]o(?:\s+de\s+cr[ée]dito)?((?:\s+(?!d[aeo]s?\s)\p{L}+)?)\s+(d[aeo]s?)\s+((?:(?!(?:em|no|na|nos|nas|por|para|pra|que|e|hoje|ontem|anteontem|dia|vou|pagar|pago|paga|pagamento|cr[ée]dito|d[ée]bito|d[aeo]s?)(?![\p{L}]))\p{L}+\s*){1,3})/iu

// "cartão da Ana": é de outra pessoa quando nenhum cartão cadastrado tem esse nome.
function findOtherPersonCard(message, cards) {
  const match = message.match(CARD_OWNER)
  if (!match) return null
  const owner = normalizeMoneyCommand(match[3])
  if (cards.some((card) => normalizeMoneyCommand(card.name).includes(owner))) return null
  const name = ['Cartão', match[1].trim(), match[2].toLowerCase(), match[3].trim()]
  return { text: match[0], name: name.filter(Boolean).join(' ').slice(0, 60) }
}

function parseInstallments(normalizedMessage) {
  const patterns = [
    /\bem\s+(\d{1,2})\s*x\b/,
    /\b(\d{1,2})\s*x\b/,
    /\bem\s+(\d{1,2})\s+vez(?:es)?\b/,
    /\b(\d{1,2})\s+vez(?:es)?\b/,
    /\b(\d{1,2})\s+parcelas?\b/,
  ]

  for (const pattern of patterns) {
    const match = normalizedMessage.match(pattern)
    if (match) {
      const value = Number(match[1])
      if (value >= 1 && value <= 48) return value
    }
  }

  if (normalizedMessage.includes('parcel')) return ''
  return 1
}

function hasCreditIntent(normalizedMessage, cards) {
  const mentionsRegisteredCard = cards.some((card) => {
    const normalizedName = normalizeMoneyCommand(card.name)
    return normalizedName && normalizedMessage.includes(normalizedName)
  })

  return (
    mentionsRegisteredCard ||
    normalizedMessage.includes('cartao') ||
    normalizedMessage.includes('credito') ||
    normalizedMessage.includes('parcel') ||
    /\b\d{1,2}\s*x\b/.test(normalizedMessage) ||
    /\b\d{1,2}\s+vez(?:es)?\b/.test(normalizedMessage)
  )
}

function findCard(normalizedMessage, cards) {
  return [...cards]
    .sort((a, b) => normalizeMoneyCommand(b.name).length - normalizeMoneyCommand(a.name).length)
    .find((card) => {
      const normalizedName = normalizeMoneyCommand(card.name)
      const matchesName = normalizedName && normalizedMessage.includes(normalizedName)
      const matchesLast4 = card.last4 && normalizedMessage.includes(String(card.last4))
      return matchesName || matchesLast4
    })
}

function findDuplicateCreditDraft(draft, transactions) {
  if (!draft.amount || !draft.categoryId) return null

  return (
    transactions.find((transaction) => {
      const existingPurchaseDate = transaction.originalPurchaseDate || transaction.purchaseDate

      const existingTotal =
        transaction.originalAmount || (!transaction.isInstallment ? transaction.amount : null)

      return (
        transaction.isCreditPurchase &&
        (transaction.cardId || '') === draft.cardId &&
        existingPurchaseDate === draft.purchaseDate &&
        Number(existingTotal) === Number(draft.amount) &&
        transaction.categoryId === draft.categoryId
      )
    }) || null
  )
}

export function buildMoneyCreditDraft({
  message,
  categories = [],
  creditCards = [],
  transactions = [],
  now = new Date(),
}) {
  const normalizedMessage = normalizeMoneyCommand(message)
  const activeCards = creditCards.filter((card) => card.active !== false)

  if (!normalizedMessage || !hasCreditIntent(normalizedMessage, activeCards)) {
    return null
  }

  // A data e o cartão saem do texto para não virarem data da compra nem descrição.
  const otherPersonCard = findOtherPersonCard(message, activeCards)
  const payDatePhrase = normalizedMessage.match(PAY_DATE)?.[0]
  const payDayPhrase = payDatePhrase ? '' : normalizedMessage.match(PAY_DAY)?.[0]
  const purchaseText = [
    otherPersonCard && normalizeMoneyCommand(otherPersonCard.text),
    payDatePhrase || payDayPhrase,
  ]
    .filter(Boolean)
    .reduce((text, part) => text.replace(part, ' '), normalizedMessage)
    .replace(/\bvou\b|\be\s*$/g, ' ')

  const messageWithExpenseContext = /\b(gastei|paguei|comprei|despesa|custou)\b/.test(
    normalizedMessage,
  )
    ? purchaseText
    : `Comprei ${purchaseText}`

  const baseResponse = buildMoneyTransactionDraft({
    message: messageWithExpenseContext,
    categories,
    transactions,
    now,
    allowAdvanced: true,
  })

  if (!baseResponse || baseResponse.type !== 'transaction_draft') {
    return null
  }

  const matchedCard = otherPersonCard ? null : findCard(normalizedMessage, activeCards)
  const selectedCard =
    matchedCard || (!otherPersonCard && activeCards.length === 1 ? activeCards[0] : null)

  const installments = parseInstallments(normalizedMessage)
  let purchaseDate = baseResponse.draft.date
  let firstDueDate = payDatePhrase
    ? parseFirstDueDate(`vence ${payDatePhrase}`, purchaseDate)
    : parsePaymentDay(normalizedMessage, purchaseDate) ||
      parseFirstDueDate(normalizedMessage, purchaseDate)
  if (
    !payDatePhrase &&
    !payDayPhrase &&
    firstDueDate &&
    purchaseDate === firstDueDate &&
    /\b\d{1,2}[/-]\d{1,2}\b/.test(normalizedMessage)
  ) {
    purchaseDate = isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
    firstDueDate = parseFirstDueDate(normalizedMessage, purchaseDate)
  }
  const draft = {
    ...baseResponse.draft,
    type: 'expense',
    paymentMethod: 'credit_card',
    date: '',
    purchaseDate,
    firstDueDate,
    cardId: selectedCard?.id || '',
    cardName: selectedCard?.name || otherPersonCard?.name || '',
    cardLast4: selectedCard?.last4 || '',
    installments,
    isInstallment: Number(installments) > 1,
    source: 'money_assistant',
  }

  const missingFields = []
  if (!draft.amount) missingFields.push('amount')
  if (!draft.categoryId) missingFields.push('categoryId')
  if (!draft.purchaseDate) missingFields.push('purchaseDate')
  if (!draft.cardId && !draft.firstDueDate) missingFields.push('firstDueDate')
  if (!Number(draft.installments)) missingFields.push('installments')

  const warnings = [...(baseResponse.warnings || [])]
  if (!draft.cardId && !draft.firstDueDate) {
    warnings.push(
      activeCards.length && !otherPersonCard
        ? 'Não identifiquei o cartão. Selecione um ou informe quando você vai pagar.'
        : 'Informe quando você vai pagar esta compra.',
    )
  }

  if (findDuplicateCreditDraft(draft, transactions)) {
    warnings.push(
      'Já existe uma compra com o mesmo cartão, valor, data e categoria. Revise para evitar duplicidade.',
    )
  }

  return {
    type: 'credit_transaction_draft',
    title: Number(installments) > 1 ? 'Revise a compra parcelada' : 'Revise a compra no cartão',
    text: 'Confira o valor, o cartão e o dia do pagamento antes de salvar.',
    draft,
    missingFields,
    warnings,
  }
}
