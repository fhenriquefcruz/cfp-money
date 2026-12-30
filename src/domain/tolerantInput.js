import { addDaysIso } from './investmentDates'

// Aceita o jeito como cada pessoa escreve e devolve um formato só (lei de Postel).

const cents = (whole, fraction = '') =>
  Number(whole.replace(/\D/g, '') || 0) * 100 + Number(fraction.padEnd(2, '0'))

// "50", "1.234,56", "1,234.56", "R$ 1.234" e "1234.5" viram centavos.
// O ambíguo, como "1,234", e o que não dá para ler viram null: com dinheiro não se adivinha.
export function readMoney(value) {
  const [, before, after, body] =
    /^([-−]?)\s*(?:R\$)?\s*([-−]?)\s*(.*?)\s*(?:reais)?$/i.exec(String(value ?? '').trim()) || []
  if (!body || (before && after)) return null
  const thousands = /^(.*\d)\s*mil$/i.exec(body)
  // Espaço no meio só vale como milhar escrito por inteiro, como "1 234,56".
  const plain = /^\d{1,3}(?:\s\d{3})+,\d{2}$/.test(body) ? body.replace(/\s/g, '') : body
  const parts =
    /^(\d+|[1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d{0,2}(?:,\d{3}){2,})$/.exec(plain) ||
    /^(\d+|[1-9]\d{0,2}(?:\.\d{3})+),(\d{0,2})$/.exec(plain) ||
    /^(\d+|[1-9]\d{0,2}(?:,\d{3})+)\.(\d{0,2})$/.exec(plain) ||
    /^()[.,](\d{1,2})$/.exec(plain)
  let total = parts && cents(parts[1], parts[2])
  if (thousands) {
    total = readMoney(thousands[1])
    if (total !== null) total *= 1000
  }
  if (!parts && !thousands) return null
  if (!Number.isSafeInteger(total)) return null
  return (before || after) && total ? -total : total
}

// Texto colado: aceita também uma frase, desde que só tenha um número e ele venha depois de "R$".
export function readPastedMoney(value) {
  const text = String(value ?? '')
  const read = readMoney(text)
  if (read !== null) return read
  const numbers = text.match(/\d[\d.,]*/g) || []
  const [, amount] = /(?:^|[^a-z])R\$\s*(\d[\d.,]*)/i.exec(text) || []
  if (!amount || numbers.length !== 1 || /\d\s*mi/i.test(text)) return null
  return readMoney(amount.replace(/[.,]$/, ''))
}

// A frase do problema, ou vazio quando o valor serve.
export function moneyProblem(value, { optional = false, zero = false } = {}) {
  if (!String(value ?? '').trim()) return optional ? '' : 'Escreva um valor, como 500 ou 1.234,56.'
  const read = readMoney(value)
  if (read === null) return 'Não entendi o valor. Escreva como 500 ou 1.234,56.'
  if (read < 0) return 'O valor não pode ser negativo.'
  return read > 0 || zero ? '' : 'O valor precisa ser maior que zero.'
}

export const writeMoney = (value) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    value / 100,
  )

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const NEARBY = { ontem: -1, hoje: 0, amanha: 1 }

// "5/1", "05.01.27", "5 de janeiro", "hoje" e "2027-01-05" viram AAAA-MM-DD. Sem ano, vale a data mais próxima de hoje.
export function readDate(value, today) {
  const text = String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (Object.hasOwn(NEARBY, text)) return addDaysIso(today, NEARBY[text])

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

  const thisYear = Number(today.slice(0, 4))
  const years = year ? [String(year).padStart(4, '20')] : [thisYear, thisYear + 1, thisYear - 1]
  const distance = (date) => Math.abs(new Date(date) - new Date(today))
  return (
    years
      .map((option) => realDate(option, month, day))
      .filter(Boolean)
      .sort((first, second) => distance(first) - distance(second))[0] || null
  )
}

function realDate(year, month, day) {
  const date = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
  const real = new Date(`${date}T12:00:00Z`)
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(date) ? date : null
}

// "Ana <ana@x.com>", "mailto:ana@x.com" e "ana@x.com." viram "ana@x.com". Espaço no meio fica: é erro.
export const cleanEmail = (value) => {
  const text = String(value ?? '')
  return (/<([^<>]+)>/.exec(text)?.[1] || text)
    .trim()
    .replace(/^mailto:/i, '')
    .replace(/\s*([@.])\s*/g, '$1')
    .replace(/[,;.]+$/, '')
    .toLowerCase()
}

export const isEmail = (value) =>
  /^[^\s@<>]+@[^\s@.<>]+(?:\.[^\s@.<>]+)*\.[^\s@.<>]{2,}$/.test(cleanEmail(value))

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
  'ig.com.br',
  'globo.com',
  'msn.com',
  'me.com',
  'mail.com',
  'ymail.com',
  'gmx.com',
  'proton.me',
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
