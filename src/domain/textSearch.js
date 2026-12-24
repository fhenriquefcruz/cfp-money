import { getTransactionLedgerDate, formatTransactionIsoDate } from './transactionDates'

export const normalizeSearchText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export const searchWords = (query) =>
  normalizeSearchText(query).replace(/r\$/g, ' ').split(/\s+/).filter(Boolean)

// "1.234,56", "1234.56" e "1234" viram "1234,56", "1234,56" e "1234".
function amountTerm(word) {
  if (!/^\d[\d.,]*$/.test(word)) return ''
  if (/^\d+\.\d{1,2}$/.test(word)) return word.replace('.', ',')
  return word.replace(/\./g, '')
}

function matchesAmount(amount, word) {
  const term = amountTerm(word)
  if (!term || !Number.isFinite(Number(amount))) return false
  const text = Math.abs(Number(amount)).toFixed(2).replace('.', ',')
  // Sem centavos, exige os reais exatos: "18" não traz tudo que custa 180.
  return term.includes(',') ? text.startsWith(term) : text.split(',')[0] === term
}

const matchesDate = (transaction, word) =>
  /^\d{1,2}\/\d/.test(word) &&
  formatTransactionIsoDate(getTransactionLedgerDate(transaction)).startsWith(
    word.replace(/^(\d)\//, '0$1/').replace(/\/(\d)\//, '/0$1/'),
  )

export function transactionMatchesSearch(transaction, words) {
  if (!words.length) return true
  const text = normalizeSearchText(
    [
      transaction.description,
      transaction.categoryName,
      transaction.notes,
      transaction.cardName,
    ].join(' '),
  )
  return words.every(
    (word) =>
      text.includes(word) ||
      matchesAmount(transaction.amount, word) ||
      matchesDate(transaction, word),
  )
}
