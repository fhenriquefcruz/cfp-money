import { ACCOUNT_TYPES } from './accounts'
import { normalizeSearchText as clean, searchWords, transactionMatchesSearch } from './textSearch'
import { formatTransactionIsoDate, getTransactionLedgerDate } from './transactionDates'

// Palavras do dia a dia que levam à tela certa, ainda que o menu use outro nome.
const PAGE_SYNONYMS = {
  '/dashboard': 'resumo painel',
  '/accounts': 'banco carteira corretora saldo',
  '/transactions': 'lançamentos movimentações extrato receitas despesas gastos',
  '/transactions?view=cards': 'cartão de crédito parcelas limite',
  '/savings': 'poupança dinheiro guardado aporte',
  '/investments': 'aplicações renda fixa ações rentabilidade',
  '/budgets': 'limite de gastos',
  '/goals': 'objetivos',
  '/reports': 'gráficos análise exportar csv pdf',
  '/money': 'assistente',
  '/categories': 'classificação',
  '/profile': 'configurações plano privacidade notificações',
}

const KIND_ORDER = ['page', 'account', 'card', 'category', 'goal', 'transaction']
const TYPE_LABELS = { income: 'Receita', expense: 'Despesa', savings: 'Poupança' }

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const row = (id, label, to, kind, context = '', synonyms = '') => ({
  id,
  label,
  to,
  kind,
  context,
  searchable: clean(`${label} ${context} ${synonyms}`),
})

function transactionContext(items) {
  const dates = items.map(getTransactionLedgerDate).filter(Boolean).sort()
  const first = dates[0]
  const last = dates.at(-1)
  const period =
    first === last
      ? first && formatTransactionIsoDate(first)
      : `${formatTransactionIsoDate(first)} a ${formatTransactionIsoDate(last)}`

  if (items.length > 1) {
    return [`${items.length} lançamentos`, period].filter(Boolean).join(' · ')
  }
  const [{ type, isSavings, amount }] = items
  return [
    TYPE_LABELS[isSavings ? 'savings' : type],
    period,
    Number.isFinite(amount) && money.format(amount),
  ]
    .filter(Boolean)
    .join(' · ')
}

// Parcelas e recorrências têm o mesmo nome e abrem a mesma lista: uma linha basta.
function transactionRows(transactions, words) {
  const groups = new Map()
  transactions.forEach((item, index) => {
    if (!transactionMatchesSearch(item, words)) return
    const label = item.description || item.categoryName || 'Transação'
    const key = clean(label)
    const group = groups.get(key) || { id: item.id || index, label, items: [] }
    group.items.push(item)
    groups.set(key, group)
  })

  return [...groups.values()].map(({ id, label, items }) =>
    row(
      `transaction:${id}`,
      label,
      `/transactions?search=${encodeURIComponent(label)}&scope=all`,
      'transaction',
      transactionContext(items),
    ),
  )
}

export function searchGlobal({
  query = '',
  pages = [],
  transactions = [],
  accounts = [],
  categories = [],
  goals = [],
  creditCards = [],
} = {}) {
  const pageRows = pages.map(([label, to]) =>
    row(`page:${to}`, label, to, 'page', '', PAGE_SYNONYMS[to]),
  )
  const words = searchWords(query)
  if (!words.length) return pageRows.slice(0, 8)

  const others = [
    ...accounts
      .filter(({ archived }) => !archived)
      .map((item, index) =>
        row(
          `account:${item.id || index}`,
          item.name || 'Conta',
          '/accounts',
          'account',
          ['Conta', ACCOUNT_TYPES[item.type]].filter(Boolean).join(' · '),
        ),
      ),
    ...creditCards.map((item, index) =>
      row(
        `card:${item.id || index}`,
        item.name || 'Cartão',
        `/transactions?view=cards&card=${encodeURIComponent(item.id || '')}`,
        'card',
        item.last4 ? `Cartão Final ${item.last4}` : 'Cartão',
      ),
    ),
    ...categories.map((item, index) =>
      row(
        `category:${item.id || index}`,
        item.name || 'Categoria',
        '/categories',
        'category',
        'Categoria',
      ),
    ),
    ...goals.map((item, index) =>
      row(`goal:${item.id || index}`, item.name || 'Meta', '/goals', 'goal', 'Meta'),
    ),
  ]

  const queryText = clean(query)
  const rank = ({ label }) => {
    const text = clean(label)
    return text === queryText ? 0 : text.startsWith(queryText) ? 1 : 2
  }

  return [
    ...[...pageRows, ...others].filter(({ searchable }) =>
      words.every((word) => searchable.includes(word)),
    ),
    ...transactionRows(transactions, words),
  ]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        a.label.localeCompare(b.label, 'pt-BR'),
    )
    .slice(0, 10)
}

export { clean as normalizeGlobalSearchText }
