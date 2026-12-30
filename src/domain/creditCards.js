import { networkName } from './cardNetwork'

function clampDay(day) {
  const value = Number(day)
  if (!Number.isFinite(value)) return 1
  return Math.min(31, Math.max(1, Math.trunc(value)))
}

// Os dias do cartão são opcionais: vazio continua vazio, em vez de virar dia 1.
const optionalDay = (day) => (Number(day) > 0 ? clampDay(day) : null)

function asLocalDate(value) {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate())
  }

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day)
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw new Error('Data inválida.')
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate()
}

function dateWithClampedDay(year, monthIndex, day) {
  return new Date(year, monthIndex, Math.min(clampDay(day), daysInMonth(year, monthIndex)))
}

function addMonthsWithDay(value, amount, preferredDay) {
  const date = asLocalDate(value)
  const target = new Date(date.getFullYear(), date.getMonth() + amount, 1)
  return dateWithClampedDay(target.getFullYear(), target.getMonth(), preferredDay)
}

function toIsoDate(value) {
  const date = asLocalDate(value)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function toMonthKey(value) {
  const date = asLocalDate(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

// Mesmo dia em outro mês; nos meses curtos, usa o último dia e depois volta ao preferido.
export const shiftDueDate = (value, months, day = asLocalDate(value).getDate()) =>
  toIsoDate(addMonthsWithDay(value, months, day))

// O dia em que a pessoa paga. Nos cartões antigos ele fica à parte, para o dia novo não
// tirar do mês as compras que já estavam na fatura; zero quer dizer "sem dia".
export const paymentDay = (card) => optionalDay(card?.payDay ?? card?.dueDay)

export function normalizeCreditCard(card = {}) {
  return {
    id: card.id || null,
    name: String(card.name || '').trim(),
    last4: String(card.last4 || '')
      .replace(/\D/g, '')
      .slice(-4),
    network: networkName(card.network) ? card.network : '',
    closingDay: optionalDay(card.closingDay),
    dueDay: optionalDay(card.dueDay),
    ...(card.payDay != null && { payDay: optionalDay(card.payDay) ?? 0 }),
    limit: Math.max(0, Number(card.limit) || 0),
    active: card.active !== false,
  }
}

// Só com o dia do pagamento, a compra vai para o próximo dia desses.
function scheduleDays(card = {}) {
  const dueDay = paymentDay(card)
  const lastDayBefore = dueDay > 1 ? dueDay - 1 : 31
  return {
    dueDay: dueDay ?? 1,
    closingDay: optionalDay(card.closingDay) ?? (dueDay ? lastDayBefore : 1),
  }
}

// Mês de uma compra antiga, pelos dias do cadastro original. Sem dia nenhum, o da própria compra.
export function invoiceMonthOf(purchaseDate, { closingDay, dueDay } = {}) {
  if (!optionalDay(closingDay) && !optionalDay(dueDay)) return String(purchaseDate).slice(0, 7)
  return calculateInvoiceSchedule(purchaseDate, { closingDay, dueDay }).invoiceMonth
}

export function calculateInvoiceSchedule(purchaseDate, rawCard, firstDueDate) {
  const purchase = asLocalDate(purchaseDate)
  const { closingDay, dueDay } = scheduleDays(rawCard)

  const closingMonthOffset = purchase.getDate() > closingDay ? 1 : 0

  const closingMonth = new Date(purchase.getFullYear(), purchase.getMonth() + closingMonthOffset, 1)

  let closingDate = dateWithClampedDay(
    closingMonth.getFullYear(),
    closingMonth.getMonth(),
    closingDay,
  )

  const dueMonthOffset = dueDay > closingDay ? 0 : 1
  let dueDate = dateWithClampedDay(
    closingDate.getFullYear(),
    closingDate.getMonth() + dueMonthOffset,
    dueDay,
  )

  if (firstDueDate) {
    dueDate = asLocalDate(firstDueDate)
    const closingMonthOffset = dueDay > closingDay ? 0 : -1
    closingDate = dateWithClampedDay(
      dueDate.getFullYear(),
      dueDate.getMonth() + closingMonthOffset,
      closingDay,
    )
  }

  return {
    purchaseDate: toIsoDate(purchase),
    closingDate: toIsoDate(closingDate),
    dueDate: toIsoDate(dueDate),
    invoiceMonth: toMonthKey(dueDate),
  }
}

export function splitInstallmentAmounts(totalAmount, installments) {
  const count = Math.max(1, Math.trunc(Number(installments) || 1))
  const totalCents = Math.round(Number(totalAmount) * 100)

  if (!Number.isFinite(totalCents) || totalCents <= 0) {
    throw new Error('Valor total inválido.')
  }

  const base = Math.floor(totalCents / count)
  const remainder = totalCents - base * count

  return Array.from({ length: count }, (_, index) => (base + (index < remainder ? 1 : 0)) / 100)
}

export function buildCreditTransaction({
  baseData,
  totalAmount,
  purchaseDate,
  firstDueDate,
  card: rawCard,
}) {
  const card = normalizeCreditCard(rawCard)
  const schedule = calculateInvoiceSchedule(purchaseDate, card, firstDueDate)

  return {
    ...baseData,
    type: 'expense',
    amount: Number(totalAmount),
    date: schedule.dueDate,
    purchaseDate: schedule.purchaseDate,
    originalPurchaseDate: schedule.purchaseDate,
    invoiceClosingDate: schedule.closingDate,
    dueDate: schedule.dueDate,
    invoiceMonth: schedule.invoiceMonth,
    paymentMethod: 'credit_card',
    cardId: card.id,
    cardName: card.name,
    cardLast4: card.last4,
    cardClosingDay: card.closingDay,
    cardDueDay: card.dueDay,
    isCreditPurchase: true,
  }
}

export function buildInstallmentTransactions({
  baseData,
  totalAmount,
  installments,
  purchaseDate,
  firstDueDate,
  card: rawCard,
  groupId,
}) {
  const card = normalizeCreditCard(rawCard)
  const schedule = calculateInvoiceSchedule(purchaseDate, card, firstDueDate)
  const amounts = splitInstallmentAmounts(totalAmount, installments)
  const resolvedGroupId = groupId || `${Date.now()}_${Math.random().toString(36).slice(2)}`

  return amounts.map((amount, index) => {
    const dueDate = addMonthsWithDay(
      schedule.dueDate,
      index,
      firstDueDate ? asLocalDate(firstDueDate).getDate() : paymentDay(card),
    )

    return {
      ...baseData,
      type: 'expense',
      amount,
      date: toIsoDate(dueDate),
      purchaseDate: schedule.purchaseDate,
      originalPurchaseDate: schedule.purchaseDate,
      invoiceClosingDate:
        index === 0
          ? schedule.closingDate
          : toIsoDate(addMonthsWithDay(schedule.closingDate, index, card.closingDay)),
      dueDate: toIsoDate(dueDate),
      invoiceMonth: toMonthKey(dueDate),
      paymentMethod: 'credit_card',
      cardId: card.id,
      cardName: card.name,
      cardLast4: card.last4,
      cardClosingDay: card.closingDay,
      cardDueDay: card.dueDay,
      isCreditPurchase: true,
      isInstallment: true,
      installmentNum: index + 1,
      installmentOf: amounts.length,
      installmentGroupId: resolvedGroupId,
      originalAmount: Number(totalAmount),
    }
  })
}
