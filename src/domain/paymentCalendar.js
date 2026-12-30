import { PAYMENT_STATUS } from './paymentControl'

// Do que mais preocupa para o que já está resolvido: o dia mostra sempre o pior estado dele.
const URGENCY = ['overdue', 'unknown', 'pending', 'paid']

export const calendarState = (status) =>
  status === PAYMENT_STATUS.PARTIAL ? 'pending' : URGENCY.includes(status) ? status : 'unknown'

const worst = (states) => URGENCY.find((state) => states.includes(state)) || ''
const sumAmounts = (items) =>
  items.reduce((total, item) => total + Math.round((Number(item.amount) || 0) * 100), 0) / 100

const localDay = (now) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')

// Folhinha do mês: cada conta cai no dia em que vence ou foi paga.
export function buildPaymentCalendar(bills = [], month, now = new Date()) {
  const [year, monthNumber] = month.split('-').map(Number)
  const length = new Date(year, monthNumber, 0).getDate()
  const today = localDay(now)

  const days = Array.from({ length }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`
    const items = bills
      .filter((bill) => bill.date === date)
      .sort(
        (a, b) =>
          URGENCY.indexOf(calendarState(a.status)) - URGENCY.indexOf(calendarState(b.status)),
      )
    return {
      day: index + 1,
      date,
      items,
      amount: sumAmounts(items),
      state: worst(items.map((item) => calendarState(item.status))),
      isToday: date === today,
    }
  })

  return {
    days,
    blanksBefore: new Date(year, monthNumber - 1, 1).getDay(),
    undated: bills.filter((bill) => !days.some(({ date }) => date === bill.date)),
    closed: bills.length > 0 && bills.every((bill) => calendarState(bill.status) === 'paid'),
  }
}

// O dia que a folhinha já abre: o atraso mais antigo, depois hoje, depois a próxima conta.
export function initialCalendarDay({ days = [] } = {}) {
  const withItems = days.filter(({ items }) => items.length)
  const today = days.find(({ isToday }) => isToday)
  return (
    withItems.find(({ state }) => state === 'overdue') ||
    withItems.find(({ isToday }) => isToday) ||
    withItems.find(({ state, date }) => state !== 'paid' && (!today || date > today.date)) ||
    withItems.find(({ state }) => state !== 'paid') ||
    withItems.at(-1) ||
    null
  )
}
