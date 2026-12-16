export const ACCOUNT_TYPES = Object.freeze({
  bank: 'Banco',
  broker: 'Corretora',
  wallet: 'Carteira',
  cash: 'Dinheiro em espécie',
  other: 'Outra',
})

export const ACCOUNT_ICONS = Object.freeze({
  landmark: 'Banco',
  'chart-no-axes-combined': 'Corretora',
  wallet: 'Carteira',
  banknote: 'Dinheiro',
  circle: 'Outro',
})

export const MAX_ACCOUNT_BALANCE_CENTS = 999_999_999_999

export function parseAccountBalance(value) {
  const text = String(value ?? '').trim()
  if (!/^-?\d{1,10}(?:[,.]\d{1,2})?$/.test(text)) {
    throw new Error('Informe o saldo inicial em reais, com até duas casas decimais.')
  }
  const negative = text.startsWith('-')
  const [whole, fraction = ''] = text.replace(/^-/, '').split(/[,.]/)
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (cents > MAX_ACCOUNT_BALANCE_CENTS) throw new Error('Saldo inicial acima do limite permitido.')
  return negative && cents !== 0 ? -cents : cents
}

export function accountBalanceInput(cents) {
  if (!Number.isSafeInteger(cents) || Math.abs(cents) > MAX_ACCOUNT_BALANCE_CENTS) return ''
  const absolute = Math.abs(cents)
  return `${cents < 0 ? '-' : ''}${Math.floor(absolute / 100)},${String(absolute % 100).padStart(2, '0')}`
}

export function formatAccountBalance(cents) {
  if (!Number.isSafeInteger(cents) || Math.abs(cents) > MAX_ACCOUNT_BALANCE_CENTS) {
    return 'Saldo indisponível'
  }
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
}

// Explicit allowlist: never persist ids, timestamps or an arbitrary caller-supplied field.
export function normalizeAccountFields(input = {}) {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (input.institution !== undefined && typeof input.institution !== 'string') {
    throw new Error('Informe uma instituição válida.')
  }
  const institution = (input.institution ?? '').trim()
  if (!name || name.length > 80 || /[\r\n\t]/.test(name)) {
    throw new Error('Informe um nome de conta válido (até 80 caracteres).')
  }
  if (typeof input.type !== 'string' || !Object.hasOwn(ACCOUNT_TYPES, input.type)) {
    throw new Error('Selecione um tipo de conta válido.')
  }
  if (
    institution.length > 120 ||
    /[\r\n\t]/.test(institution) ||
    (['bank', 'broker'].includes(input.type) && !institution)
  ) {
    throw new Error('Informe uma instituição válida (obrigatória para banco e corretora).')
  }
  if (typeof input.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(input.color)) {
    throw new Error('Selecione uma cor válida.')
  }
  if (typeof input.icon !== 'string' || !Object.hasOwn(ACCOUNT_ICONS, input.icon)) {
    throw new Error('Selecione um ícone válido.')
  }
  if (
    !Number.isSafeInteger(input.initialBalanceCents) ||
    Math.abs(input.initialBalanceCents) > MAX_ACCOUNT_BALANCE_CENTS
  ) {
    throw new Error('Saldo inicial inválido; use centavos inteiros dentro do limite permitido.')
  }
  return {
    name,
    type: input.type,
    institution,
    color: input.color.toLowerCase(),
    icon: input.icon,
    initialBalanceCents: input.initialBalanceCents === 0 ? 0 : input.initialBalanceCents,
  }
}

export function sortAccounts(accounts = []) {
  return [...accounts].sort(
    (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id),
  )
}
