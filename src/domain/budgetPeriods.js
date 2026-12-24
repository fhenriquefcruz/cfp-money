import { getTransactionLedgerDate } from './transactionDates'

const MONTH = /^\d{4}-\d{2}/

export function budgetMonthKey(value = new Date()) {
  if (typeof value === 'string') return MONTH.test(value) ? value.slice(0, 7) : ''

  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getBudgetForMonth(
  budgets = [],
  categoryId,
  monthKey,
  currentMonthKey = budgetMonthKey(),
) {
  if (!categoryId || !MONTH.test(monthKey || '')) return null

  const versions = budgets
    .filter((budget) => budget.categoryId === categoryId)
    .map((budget) => ({
      budget,
      effectiveMonth: MONTH.test(budget.monthKey || '')
        ? budget.monthKey.slice(0, 7)
        : currentMonthKey,
      explicitMonth: MONTH.test(budget.monthKey || ''),
    }))
    .filter(({ effectiveMonth }) => effectiveMonth && effectiveMonth <= monthKey)
    .sort(
      (first, second) =>
        second.effectiveMonth.localeCompare(first.effectiveMonth) ||
        Number(second.explicitMonth) - Number(first.explicitMonth),
    )

  const latest = versions[0]?.budget || null
  if (!latest || latest.disabled) return null
  return latest
}

export const getBudgetTransactionMonth = (transaction) =>
  getTransactionLedgerDate(transaction).slice(0, 7)

export function getBudgetTransactions(transactions = [], categoryId, monthKey) {
  return transactions.filter(
    (transaction) =>
      transaction.type === 'expense' &&
      !transaction.isSavings &&
      transaction.paymentStatus !== 'cancelled' &&
      transaction.flowType !== 'transfer' &&
      transaction.kind !== 'transfer' &&
      (!categoryId || transaction.categoryId === categoryId) &&
      getTransactionLedgerDate(transaction)?.slice(0, 7) === monthKey,
  )
}

export const getBudgetSpent = (transactions = [], categoryId, monthKey) =>
  getBudgetTransactions(transactions, categoryId, monthKey).reduce(
    (total, transaction) => total + (+transaction.amount || 0),
    0,
  )

export function shiftBudgetMonth(monthKey, amount) {
  if (!MONTH.test(monthKey || '')) return ''
  const [year, month] = monthKey.split('-').map(Number)
  return budgetMonthKey(new Date(year, month - 1 + amount, 1))
}

function getBudgetsForMonth(budgets, monthKey, currentMonthKey) {
  return budgets.filter(
    (budget) =>
      budget.categoryId &&
      getBudgetForMonth(budgets, budget.categoryId, monthKey, currentMonthKey) === budget,
  )
}

export function buildMonthlyBudgetOverview({
  budgets = [],
  transactions = [],
  monthKey = budgetMonthKey(),
  currentMonthKey = budgetMonthKey(),
} = {}) {
  const monthBudgets = getBudgetsForMonth(budgets, monthKey, currentMonthKey)
  const items = monthBudgets.map((budget) => {
    const amount = +budget.amount || 0
    const spent = getBudgetSpent(transactions, budget.categoryId, monthKey)

    return {
      ...budget,
      amount,
      spent,
      percent: amount > 0 ? (spent / amount) * 100 : 0,
    }
  })
  const budgetedCategoryIds = new Set(items.map(({ categoryId }) => categoryId))
  const totalBudgeted = items.reduce((total, item) => total + item.amount, 0)
  const totalSpent = items.reduce((total, item) => total + item.spent, 0)
  const totalExceeded = items.reduce(
    (total, item) => total + Math.max(0, item.spent - item.amount),
    0,
  )
  const totalUnbudgetedSpent = getBudgetTransactions(transactions, null, monthKey).reduce(
    (total, transaction) =>
      budgetedCategoryIds.has(transaction.categoryId) ? total : total + (+transaction.amount || 0),
    0,
  )

  return {
    monthKey,
    items,
    totalBudgeted,
    totalSpent,
    totalUnbudgetedSpent,
    totalExceeded,
  }
}
