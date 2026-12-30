import { addDaysIso } from './investmentDates'

// Aceita o jeito como cada pessoa escreve e devolve um formato só (lei de Postel).

const cents = (whole, fraction = '') =>
  Number(whole.replace(/\D/g, '') || 0) * 100 + Number(fraction.padEnd(2, '0'))

// "50", "1.234,56", "1,234.56", "R$ 1.234" e "1234.5" viram centavos.
// O ambíguo, como "1,234", e o que não dá para ler viram null: com dinheiro não se adivinha.
export function readMoney(value) {
  const thousands = /^(.*\d)\s*mil(?:\s*reais)?$/i.exec(String(value ?? '').trim())
  if (thousands) {
    const base = readMoney(thousands[1])
    return base === null ? null : base * 1000
  }
  const text = String(value ?? '').replace(/R\$|\s|reais/gi, '')
  const negative = /^[-−]/.test(text)
  const plain = text.replace(/^[-−]/, '')
  const parts =
    /^(\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3}){2,})$/.exec(plain) ||
    /^(\d+|\d{1,3}(?:\.\d{3})+),(\d{0,2})$/.exec(plain) ||
    /^(\d+|\d{1,3}(?:,\d{3})+)\.(\d{0,2})$/.exec(plain) ||
    /^()[.,](\d{1,2})$/.exec(plain)
  if (!parts) return null
  const total = cents(parts[1], parts[2])
  if (!Number.isSafeInteger(total)) return null
  return negative && total ? -total : total
}

export const writeMoney = (value) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    value / 100,
  )

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const NEARBY = { ontem: -1, hoje: 0, amanha: 1 }

// "5/1", "05.01.27", "5 de janeiro", "hoje" e "2027-01-05" viram AAAA-MM-DD. Sem ano, vale o atual.
export function readDate(value, today) {
  const text = String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (text in NEARBY) return addDaysIso(today, NEARBY[text])

  let day
  let month
  let year
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text)
  const numbers = /^(\d{1,2})[-/. ](\d{1,2})(?:[-/. ](\d{4}|\d{2}))?$/.exec(text)
  const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(text)
  const words = /^(\d{1,2})[ºo°]?(?: de)? ([a-z]{3})[a-z]*\.?(?:(?: de)? (\d{4}|\d{2}))?$/.exec(
    text,
  )
  if (iso) [, year, month, day] = iso
  else if (numbers || compact) [, day, month, year] = numbers || compact
  else if (words) {
    ;[, day, , year] = words
    month = MONTHS.indexOf(words[2]) + 1
  } else return null

  const fullYear = String(year || today.slice(0, 4)).padStart(4, '20')
  const date = [fullYear, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
  const real = new Date(`${date}T12:00:00Z`)
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(date) ? date : null
}

export const cleanEmail = (value) =>
  String(value ?? '')
    .replace(/^mailto:/i, '')
    .replace(/\s/g, '')
    .replace(/[,;.]+$/, '')
    .toLowerCase()

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(cleanEmail(value))

const DOMAINS = [
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com.br',
  'yahoo.com',
  'icloud.com',
  'live.com',
  'uol.com.br',
  'bol.com.br',
  'terra.com.br',
]

// Uma letra a mais, a menos, trocada ou duas vizinhas invertidas.
function oneSlipApart(first, second) {
  if (Math.abs(first.length - second.length) > 1) return false
  let start = 0
  while (start < first.length && first[start] === second[start]) start += 1
  let end = 0
  while (
    end < Math.min(first.length, second.length) - start &&
    first.at(-1 - end) === second.at(-1 - end)
  )
    end += 1
  const a = first.slice(start, first.length - end)
  const b = second.slice(start, second.length - end)
  return (a.length <= 1 && b.length <= 1) || (a.length === 2 && a === [...b].reverse().join(''))
}

// "ana@gmial.com" sugere "ana@gmail.com". Só sugere: quem decide é a pessoa.
export function suggestEmail(value) {
  const [name, domain, ...rest] = cleanEmail(value).split('@')
  if (!name || !domain || rest.length || DOMAINS.includes(domain)) return ''
  const match = DOMAINS.find((known) => oneSlipApart(domain, known))
  return match ? `${name}@${match}` : ''
}
