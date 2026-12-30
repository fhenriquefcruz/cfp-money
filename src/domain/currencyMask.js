import { readPastedMoney, writeMoney } from './tolerantInput'

// Campo de valor: os dígitos entram pelos centavos, no formato brasileiro.
export function maskCurrency(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''

  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(digits) / 100)
}

export function parseCurrency(masked) {
  if (!masked) return 0

  return Number(String(masked).replace(/\./g, '').replace(',', '.')) || 0
}

// Colar "R$ 1.234,5" num campo que entra pelos centavos: vale o valor escrito, não os dígitos.
// O que não dá para entender não entra: aproveitar só os dígitos gravaria outro valor.
export const pasteCurrency = (onChange, onProblem) => (event) => {
  event.preventDefault()
  const cents = readPastedMoney(event.clipboardData?.getData('text'))
  if (cents === null) {
    onProblem?.('Não entendi o valor colado. Digite só os números.')
    return
  }
  onChange(writeMoney(Math.abs(cents)))
}
