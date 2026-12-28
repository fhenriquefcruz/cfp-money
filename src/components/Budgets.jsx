// src/components/Budgets.jsx
import React, { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useBudgets, useCategories, useTransactions } from '../contexts/AppContext'
import { Button, Card, EmptyState, Input, Modal } from './ui'
import { formatCurrency } from '../utils'
import {
  budgetMonthKey,
  buildMonthlyBudgetOverview,
  getBudgetForMonth,
  getBudgetSpent,
  getBudgetTransactions,
  shiftBudgetMonth,
} from '../domain/budgetPeriods'
import { buildCategoryReviewQueue } from '../domain/categoryReview'
import { getCategoryColor } from '../domain/categoryComposition'
import PageHeader from './PageHeader'
import CategoryIcon from './CategoryIcon'

const monthLabel = (monthKey) => `${monthKey.slice(5, 7)}/${monthKey.slice(0, 4)}`

// Mesma regra de cor em todas as barras: vermelho só quando passa do limite.
const limitTone = (percent) => (percent > 100 ? 'danger' : percent >= 70 ? 'warning' : 'success')

function LimitBar({ percent, tone, label }) {
  const rounded = Math.round(percent)
  return (
    <div className="mt-3 flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, rounded)}
        aria-valuetext={`${rounded}% usado`}
        className="h-2 flex-1 overflow-hidden rounded-full bg-[--bg-hover]"
      >
        <div
          className="budget-progress-fill"
          data-tone={tone}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <span className="text-xs font-bold tabular-nums text-[--text-secondary]">{rounded}%</span>
    </div>
  )
}

function BudgetCard({ category, budget, spent, monthKey, onEdit, onRemove }) {
  const amount = +budget?.amount || 0
  const percent = amount > 0 ? (spent / amount) * 100 : 0
  const balance = amount - spent
  const isOver = balance < 0
  const tone = limitTone(percent)

  return (
    <Card className={isOver ? 'ring-2 ring-[--danger-border]' : ''}>
      <div className="flex items-center gap-3">
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in srgb, ${getCategoryColor(category)} 15%, transparent)`,
          }}
        >
          <CategoryIcon category={category} size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[--text-primary]">{category.name}</p>
          <p className="text-xs tabular-nums text-[--text-tertiary]">
            <span className="font-bold text-[--text-primary]">{formatCurrency(spent)}</span> de{' '}
            {formatCurrency(amount)}
          </p>
        </div>
        <p className="budget-balance" data-tone={tone}>
          <span className="block text-xs font-semibold">{isOver ? 'Passou' : 'Sobra'}</span>
          {formatCurrency(Math.abs(balance))}
        </p>
      </div>

      <LimitBar percent={percent} tone={tone} label={`${category.name}: uso do limite`} />

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Link
          to={`/transactions?category=${category.id}&month=${monthKey}`}
          aria-label={`Ver lançamentos de ${category.name}`}
          className="budget-card-action -ml-2"
        >
          Ver lançamentos
        </Link>
        <button
          type="button"
          onClick={() => onEdit({ categoryId: category.id, amount })}
          aria-label={`Alterar limite de ${category.name}`}
          className="budget-card-action"
        >
          Alterar
        </button>
        <button
          type="button"
          onClick={() => onRemove(category.id, monthKey, budget.id)}
          className="budget-card-action ml-auto"
          aria-label={`Remover limite de ${category.name}`}
        >
          Remover
        </button>
      </div>
    </Card>
  )
}

export default function Budgets() {
  const { transactions } = useTransactions()
  const { budgets, saveBudget, removeBudget } = useBudgets()
  const { categories } = useCategories()
  const [searchParams] = useSearchParams()
  const currentMonthKey = budgetMonthKey()
  const requestedMonth = budgetMonthKey(searchParams.get('month') || '')
  const [selectedMonth, setSelectedMonth] = useState(requestedMonth || currentMonthKey)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ categoryId: '', amount: '' })
  const [saving, setSaving] = useState(false)

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === 'expense'),
    [categories],
  )

  const overview = useMemo(
    () =>
      buildMonthlyBudgetOverview({
        budgets,
        transactions,
        monthKey: selectedMonth,
        currentMonthKey,
      }),
    [budgets, transactions, selectedMonth, currentMonthKey],
  )

  const categoryReviewCount = buildCategoryReviewQueue(
    getBudgetTransactions(transactions, null, selectedMonth),
    categories,
  ).length

  const sortedCategories = useMemo(
    () =>
      [...expenseCategories].sort((first, second) => {
        const firstBudget = getBudgetForMonth(budgets, first.id, selectedMonth, currentMonthKey)
        const secondBudget = getBudgetForMonth(budgets, second.id, selectedMonth, currentMonthKey)

        if (!firstBudget && !secondBudget) return first.name.localeCompare(second.name, 'pt-BR')
        if (!firstBudget) return 1
        if (!secondBudget) return -1

        const firstSpent = getBudgetSpent(transactions, first.id, selectedMonth)
        const secondSpent = getBudgetSpent(transactions, second.id, selectedMonth)
        const firstPercent = firstBudget.amount > 0 ? firstSpent / firstBudget.amount : 0
        const secondPercent = secondBudget.amount > 0 ? secondSpent / secondBudget.amount : 0

        return secondPercent - firstPercent
      }),
    [expenseCategories, budgets, transactions, selectedMonth, currentMonthKey],
  )

  const openEditor = ({ categoryId = '', amount = '' } = {}) => {
    setForm({
      categoryId,
      amount: amount === '' ? '' : String(amount),
    })
    setModalOpen(true)
  }

  const handleSave = async () => {
    const amount = Number(form.amount)
    if (!form.categoryId || !Number.isFinite(amount) || amount <= 0) return

    setSaving(true)
    try {
      await saveBudget(form.categoryId, amount, selectedMonth)
      setModalOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const isCurrentMonth = selectedMonth === currentMonthKey
  const selectedLabel = monthLabel(selectedMonth)
  const monthSpent = overview.totalSpent + overview.totalUnbudgetedSpent
  const usedPercent =
    overview.totalBudgeted > 0 ? (overview.totalSpent / overview.totalBudgeted) * 100 : 0
  const budgetedCategories = sortedCategories.filter((category) =>
    getBudgetForMonth(budgets, category.id, selectedMonth, currentMonthKey),
  )
  const unbudgetedCategories = sortedCategories.filter(
    (category) => !getBudgetForMonth(budgets, category.id, selectedMonth, currentMonthKey),
  )

  return (
    <div
      data-tour="budgets"
      className="operational-page budgets-premium mx-auto min-w-0 max-w-[1600px] space-y-5 pb-24 lg:pb-6"
    >
      <PageHeader
        title="Orçamento"
        period={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedMonth((month) => shiftBudgetMonth(month, -1))}
              className="budget-month-nav-button"
              aria-label="Mês anterior"
            >
              ‹
            </button>
            <span className="px-1 text-sm font-bold text-[--text-secondary]">{selectedLabel}</span>
            <button
              type="button"
              onClick={() => setSelectedMonth((month) => shiftBudgetMonth(month, 1))}
              className="budget-month-nav-button"
              aria-label="Próximo mês"
            >
              ›
            </button>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonthKey)}
                className="min-h-11 rounded-xl px-3 text-xs font-bold text-[--text-brand] hover:bg-[--brand-50]"
              >
                Mês atual
              </button>
            )}
          </div>
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => openEditor()}>
            Definir limite
          </Button>
        }
      />

      {(overview.totalBudgeted > 0 || monthSpent > 0) && (
        <Card>
          <p className="text-xs font-semibold text-[--text-tertiary]">Gasto nos limites</p>
          <p className="mt-0.5 text-xl font-black tabular-nums text-[--text-primary]">
            {formatCurrency(overview.totalSpent)}{' '}
            <span className="text-sm font-semibold text-[--text-tertiary]">
              de {formatCurrency(overview.totalBudgeted)}
            </span>
          </p>
          {overview.totalBudgeted > 0 && (
            <LimitBar percent={usedPercent} tone={limitTone(usedPercent)} label="Uso dos limites" />
          )}
          <p className="mt-2 text-xs text-[--text-secondary]">
            Total do mês {formatCurrency(monthSpent)}
            {overview.totalUnbudgetedSpent > 0 &&
              `, sendo ${formatCurrency(overview.totalUnbudgetedSpent)} sem limite definido`}
            .
          </p>
          {overview.totalExceeded > 0 && (
            <p className="mt-1 text-xs font-bold text-[--danger-text]">
              Passou do limite em {formatCurrency(overview.totalExceeded)}
            </p>
          )}
        </Card>
      )}

      {categoryReviewCount > 0 && (
        <div className="budget-review-banner">
          <p className="text-sm font-bold text-[--warning-text]">
            Revisão de categoria: {categoryReviewCount}
          </p>
          <Link
            to={`/transactions?month=${selectedMonth}&review=categories`}
            className="budget-review-banner__action"
          >
            Revisar lançamentos
          </Link>
        </div>
      )}

      {expenseCategories.length === 0 ? (
        <EmptyState
          icon="◎"
          title="Nenhuma categoria de despesa"
          description="Crie categorias de despesa e defina limites."
        />
      ) : (
        <div className="space-y-5">
          {budgetedCategories.length > 0 && (
            <div className="operational-card-grid budgets-card-grid grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {budgetedCategories.map((category) => {
                const budget = getBudgetForMonth(
                  budgets,
                  category.id,
                  selectedMonth,
                  currentMonthKey,
                )
                const spent = getBudgetSpent(transactions, category.id, selectedMonth)

                return (
                  <BudgetCard
                    key={category.id}
                    category={category}
                    budget={budget}
                    spent={spent}
                    monthKey={selectedMonth}
                    onEdit={openEditor}
                    onRemove={removeBudget}
                  />
                )
              })}
            </div>
          )}
          {unbudgetedCategories.length > 0 && (
            <Card>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-bold text-[--text-primary]">
                  Sem orçamento definido
                </h2>
                <span className="text-xs text-[--text-tertiary]">
                  {unbudgetedCategories.length} categorias
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {unbudgetedCategories.map((category) => {
                  const spent = getBudgetSpent(transactions, category.id, selectedMonth)
                  return (
                    <div
                      key={category.id}
                      className="flex min-w-0 items-center gap-2 rounded-xl border border-[--border-subtle] bg-[--bg-subtle] p-2"
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          background: `color-mix(in srgb, ${getCategoryColor(category)} 15%, transparent)`,
                        }}
                      >
                        <CategoryIcon category={category} size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[--text-primary]">
                          {category.name}
                        </p>
                        <p className="text-xs tabular-nums text-[--text-tertiary]">
                          Gasto: {formatCurrency(spent)}
                        </p>
                      </div>
                      <Link
                        to={`/transactions?category=${category.id}&month=${selectedMonth}`}
                        aria-label={`Ver lançamentos de ${category.name}`}
                        className="flex min-h-9 shrink-0 items-center rounded-lg px-2 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
                      >
                        Ver
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditor({ categoryId: category.id })}
                        className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover]"
                        aria-label={`Definir limite para ${category.name}`}
                      >
                        Definir
                      </button>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Limite a partir de ${selectedLabel}`}
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[--brand-200] bg-[--brand-50] p-3 text-xs leading-relaxed text-[--brand-700]">
            Este limite passa a valer em {selectedLabel} e continua nos meses seguintes até você
            alterá-lo novamente. Meses anteriores não serão modificados.
          </div>
          <div>
            <label
              htmlFor="budget-category"
              className="mb-1 block text-sm font-medium text-[--text-secondary]"
            >
              Categoria
            </label>
            <select
              id="budget-category"
              value={form.categoryId}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  categoryId: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-[--border-default] bg-[--bg-surface] px-4 py-2.5 text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
            >
              <option value="">Selecione uma categoria</option>
              {expenseCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Limite mensal (R$)"
            type="number"
            step="0.01"
            min="1"
            placeholder="Ex: 500,00"
            value={form.amount}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                amount: event.target.value,
              }))
            }
          />

          <Button variant="primary" fullWidth onClick={handleSave} loading={saving}>
            Salvar orçamento
          </Button>
        </div>
      </Modal>
    </div>
  )
}
