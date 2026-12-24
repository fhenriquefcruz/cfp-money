import { addDaysIso, daysBetweenIso } from './investmentDates'

export const INVESTMENT_KINDS = Object.freeze({
  fixed_income: 'Renda fixa',
  treasury: 'Tesouro Direto',
  fund: 'Fundo de investimento',
  stock: 'Ações',
  reit: 'Fundo imobiliário',
  pension: 'Previdência',
  crypto: 'Criptoativo',
  other: 'Outro',
})

export const MAX_INVESTMENT_CENTS = 999_999_999_999
export const STALE_AFTER_DAYS = 30
export const MATURITY_NOTICE_DAYS = 30

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (value) =>
  typeof value === 'string' && ISO_DATE.test(value) && addDaysIso(value, 0) === value

// Aceita "1.234,56", "1234,56", "1234.56" e "1.234".
export function parseMoneyToCents(value) {
  const text = String(value ?? '').replace(/R\$|\s/g, '')
  const plain =
    text.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(text)
      ? text.replace(/\./g, '').replace(',', '.')
      : text
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(plain)) {
    throw new Error('Informe um valor em reais, como 1.234,56.')
  }
  return Math.round(Number(plain) * 100)
}

export const centsToInput = (cents) => ((cents || 0) / 100).toFixed(2).replace('.', ',')

export function normalizeInvestmentFields(input, today) {
  const name = String(input.name ?? '').trim()
  const institution = String(input.institution ?? '').trim()
  if (!name || name.length > 80) throw new Error('Informe um nome com até 80 caracteres.')
  if (institution.length > 120) throw new Error('Use até 120 caracteres na instituição.')
  if (!Object.hasOwn(INVESTMENT_KINDS, input.kind)) throw new Error('Escolha o tipo.')
  for (const cents of [input.investedCents, input.currentCents]) {
    if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX_INVESTMENT_CENTS) {
      throw new Error('Informe valores entre zero e o limite permitido.')
    }
  }
  if (!isDate(input.valuedAt)) throw new Error('Informe a data do valor atual.')
  if (input.valuedAt > today) throw new Error('A data do valor atual não pode estar no futuro.')
  if (input.maturityDate && !isDate(input.maturityDate)) throw new Error('Vencimento inválido.')

  return {
    name,
    institution,
    kind: input.kind,
    investedCents: input.investedCents,
    currentCents: input.currentCents,
    valuedAt: input.valuedAt,
    maturityDate: input.maturityDate || null,
  }
}

// Rentabilidade simples: quanto o valor atual difere do aplicado, sem anualizar.
export function investmentReturn({ investedCents = 0, currentCents = 0 }) {
  const gainCents = currentCents - investedCents
  return { gainCents, percent: investedCents > 0 ? (gainCents / investedCents) * 100 : null }
}

export function summarizeInvestments(investments = []) {
  const total = (field) => investments.reduce((sum, item) => sum + item[field], 0)
  const totals = { investedCents: total('investedCents'), currentCents: total('currentCents') }
  return { ...totals, ...investmentReturn(totals), count: investments.length }
}

export function applyInvestmentMovement(investment, movement, today) {
  const { investedCents, currentCents } = investment
  const { type, amountCents } = movement
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) throw new Error('Valor inválido.')

  if (type === 'valuation') {
    if (!isDate(movement.date)) throw new Error('Informe a data do valor.')
    if (movement.date > today) throw new Error('A data não pode estar no futuro.')
    if (movement.date < investment.valuedAt) {
      throw new Error('Já existe um valor informado em data mais recente.')
    }
    return { currentCents: amountCents, valuedAt: movement.date }
  }

  if (amountCents === 0) throw new Error('Informe um valor maior que zero.')
  if (type === 'contribution') {
    if (Math.max(investedCents, currentCents) + amountCents > MAX_INVESTMENT_CENTS) {
      throw new Error('Valor acima do limite permitido.')
    }
    return {
      investedCents: investedCents + amountCents,
      currentCents: currentCents + amountCents,
    }
  }
  if (type === 'withdrawal') {
    if (amountCents > currentCents) throw new Error('O resgate é maior que o valor atual.')
    // O aplicado cai na mesma proporção: a rentabilidade do que ficou não muda.
    const remaining = currentCents - amountCents
    return {
      investedCents: Math.round((investedCents * remaining) / currentCents),
      currentCents: remaining,
    }
  }
  throw new Error('Movimento inválido.')
}

export function investmentAlerts(investment, today) {
  if (!investment.currentCents) return []
  const alerts = []

  if (investment.maturityDate) {
    const days = daysBetweenIso(today, investment.maturityDate)
    if (days < 0)
      alerts.push({ id: 'matured', tone: 'warning', text: 'Já venceu. Confira o resgate.' })
    else if (days <= MATURITY_NOTICE_DAYS) {
      const when = days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`
      alerts.push({ id: 'maturing', tone: 'warning', text: `Vence ${when}.` })
    }
  }

  const age = daysBetweenIso(investment.valuedAt, today)
  if (age > STALE_AFTER_DAYS) {
    alerts.push({ id: 'stale', tone: 'info', text: `Valor informado há ${age} dias. Atualize.` })
  }
  return alerts
}

export const sortInvestments = (investments = []) =>
  [...investments].sort(
    (a, b) =>
      b.currentCents - a.currentCents ||
      a.name.localeCompare(b.name, 'pt-BR') ||
      a.id.localeCompare(b.id),
  )
