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
