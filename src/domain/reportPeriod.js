import { monthKeyFromDate, shiftMonthKey } from './creditCardCenter'

const validMonth = (value) => (/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(value || '') ? value : '')

// Aceita as pontas trocadas ou só uma delas; sem nada válido, vale o mês atual.
export function resolveReportPeriod({ from, to, month } = {}, now = new Date()) {
  const first = validMonth(from) || validMonth(to) || validMonth(month) || monthKeyFromDate(now)
  const last = validMonth(to) || first
  return first <= last ? { from: first, to: last } : { from: last, to: first }
}

// A ponta que a pessoa acabou de escolher vale; se passar da outra, a outra vem junto.
export function moveReportEnd(period, end, month) {
  const next = { ...period, [end]: month }
  return next.from <= next.to ? next : { from: month, to: month }
}

export function countMonths({ from, to }) {
  const [firstYear, firstMonth] = from.split('-').map(Number)
  const [lastYear, lastMonth] = to.split('-').map(Number)
  return (lastYear - firstYear) * 12 + lastMonth - firstMonth + 1
}

export function reportShortcuts(now = new Date()) {
  const current = monthKeyFromDate(now)
  const year = now.getFullYear()
  return [
    { label: 'Este mês', from: current, to: current },
    { label: 'Últimos 12 meses', from: shiftMonthKey(current, -11), to: current },
    { label: 'Este ano', from: `${year}-01`, to: current },
    { label: 'Ano passado', from: `${year - 1}-01`, to: `${year - 1}-12` },
  ]
}
