// src/components/Budgets.jsx
import React, { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronDown } from 'lucide-react'
import { useBudgets, useCategories, useTransactions } from '../contexts/AppContext'
import { useFieldCheck } from '../hooks/useFieldCheck'
import { readMoney, writeMoney } from '../domain/tolerantInput'
import MoneyInput from './MoneyInput'
import { Button, Card, EmptyState, Modal } from './ui'
import { formatCurrency } from '../utils'
import {
  budgetMonthKey,
  buildMonthlyBudgetOverview,
  getBudgetForMonth,
  getBudgetSpent,
  getBudgetTransactions,
  shiftBudgetMonth,
} from '../domain/budgetPeriods'
import { moneyToCents } from '../domain/finance'
import { buildCategoryReviewQueue, summarizeCategoryReviews } from '../domain/categoryReview'
import { getCategoryColor } from '../domain/categoryComposition'
import PageHeader from './PageHeader'
import CategoryIcon from './CategoryIcon'
import CategoryReviewNotice from './CategoryReviewNotice'

const monthLabel = (monthKey) => {
  const [year, month] = monthKey.split('-').map(Number)
  const label = format(new Date(year, month - 1, 1), 'MMMM yyyy', { locale: ptBR })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

// Mesma regra de cor em todas as barras: vermelho só quando passa do limite.
const limitTone = (percent) => (percent > 100 ? 'danger' : percent >= 70 ? 'warning' : 'success')

function LimitBar({ percent, tone, label }) {
  // Arredondar 100,3% para 100% esconderia que o limite passou.
  const rounded = percent > 100 ? Math.ceil(percent) : Math.floor(percent)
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
  const [open, setOpen] = useState(false)
  const amount = +budget?.amount || 0
  const percent = amount > 0 ? (spent / amount) * 100 : 0
  const balance = (moneyToCents(amount) - moneyToCents(spent)) / 100
  const isOver = balance < 0
  const tone = limitTone(percent)

  return (
    <Card className={isOver ? 'ring-2 ring-[--danger-border]' : ''}>
      <div className="relative flex items-center gap-3">
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in srgb, ${getCategoryColor(category)} 15%, transparent)`,
          }}
        >
          <CategoryIcon category={category} size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="card-toggle"
          >
            <span className="truncate text-sm font-semibold text-[--text-primary]">
              {category.name}
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`shrink-0 text-[--text-tertiary] transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>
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

      {open && (
        <>
          {budget.monthKey && (
            <p className="mt-2 text-xs text-[--text-tertiary]">
              Limite vale desde {monthLabel(budget.monthKey).toLowerCase()}.
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1">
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
        </>
      )}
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
  const [saveError, setSaveError] = useState('')
  const check = useFieldCheck(form, {
    categoryId: (value) => (value ? '' : 'Escolha uma categoria.'),
    amount: (value) =>
      readMoney(value) > 0 ? '' : 'Escreva um valor maior que zero, como 500 ou 1.234,56.',
  })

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

  const categoryReviewSummary = summarizeCategoryReviews(
    buildCategoryReviewQueue(getBudgetTransactions(transactions, null, selectedMonth), categories),
  )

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
      amount: amount === '' ? '' : writeMoney(moneyToCents(amount)),
    })
    check.reset()
    setSaveError('')
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!check.checkAll()) return

    setSaving(true)
    setSaveError('')
    try {
      await saveBudget(form.categoryId, readMoney(form.amount) / 100, selectedMonth)
      setModalOpen(false)
    } catch {
      setSaveError('Não foi possível salvar o orçamento. Confira a conexão e tente de novo.')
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
  const exceeded = overview.items
    .filter((item) => item.spent > item.amount)
    .map((item) => ({
      name:
        expenseCategories.find((category) => category.id === item.categoryId)?.name ||
        'Uma categoria',
    }))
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
          {overview.totalBudgeted > 0 ? (
            <>
              <p className="text-xs font-semibold text-[--text-tertiary]">Gasto nos limites</p>
              <p className="mt-0.5 text-xl font-black tabular-nums text-[--text-primary]">
                {formatCurrency(overview.totalSpent)}{' '}
                <span className="text-sm font-semibold text-[--text-tertiary]">
                  de {formatCurrency(overview.totalBudgeted)}
                </span>
              </p>
              <LimitBar
                percent={usedPercent}
                tone={limitTone(usedPercent)}
                label="Uso dos limites"
              />
              <p className="mt-2 text-xs text-[--text-secondary]">
                Total do mês {formatCurrency(monthSpent)}
                {overview.totalUnbudgetedSpent > 0 &&
                  `, sendo ${formatCurrency(overview.totalUnbudgetedSpent)} sem limite definido`}
                .
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold text-[--text-tertiary]">Gasto do mês</p>
              <p className="mt-0.5 text-xl font-black tabular-nums text-[--text-primary]">
                {formatCurrency(monthSpent)}
              </p>
              <p className="mt-1 text-xs text-[--text-secondary]">
                Defina um limite por categoria para saber quanto ainda pode gastar.
              </p>
            </>
          )}
          {overview.totalExceeded > 0 && (
            <p className="mt-1 text-xs font-bold text-[--danger-text]">
              {exceeded.length === 1
                ? `${exceeded[0].name} passou ${formatCurrency(overview.totalExceeded)} do limite`
                : `${exceeded.length} categorias passaram do limite, ${formatCurrency(overview.totalExceeded)} no total`}
            </p>
          )}
        </Card>
      )}

      <CategoryReviewNotice
        summary={categoryReviewSummary}
        to={`/transactions?month=${selectedMonth}&review=categories`}
      />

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
                <h2 className="text-base font-bold text-[--text-primary]">Sem limite definido</h2>
                <span className="text-xs text-[--text-tertiary]">
                  {unbudgetedCategories.length}{' '}
                  {unbudgetedCategories.length === 1 ? 'categoria' : 'categorias'}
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
                        className="flex min-h-11 min-w-11 shrink-0 justify-center items-center rounded-lg px-2 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
                      >
                        Ver
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditor({ categoryId: category.id })}
                        className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover]"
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
        title={`Limite a partir de ${selectedLabel.toLowerCase()}`}
      >
        <div ref={check.formRef} className="space-y-4">
          <div className="rounded-2xl border border-[--brand-200] bg-[--brand-50] p-3 text-xs leading-relaxed text-[--brand-700]">
            Este limite passa a valer em {selectedLabel.toLowerCase()} e continua nos meses
            seguintes até você alterá-lo novamente. Meses anteriores não serão modificados.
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
              aria-invalid={check.errors.categoryId ? 'true' : undefined}
              aria-describedby={check.errors.categoryId ? 'budget-category-error' : undefined}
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
            {check.errors.categoryId && (
              <p id="budget-category-error" className="mt-1 text-xs text-[--danger-text]">
                {check.errors.categoryId}
              </p>
            )}
          </div>

          <MoneyInput
            label="Limite mensal (R$)"
            placeholder="500,00"
            value={form.amount}
            onChange={(amount) => setForm((current) => ({ ...current, amount }))}
            onBlur={check.leave('amount')}
            error={check.errors.amount}
          />
          {saveError && (
            <p role="alert" className="text-sm text-[--danger-text]">
              {saveError}
            </p>
          )}

          <Button variant="primary" fullWidth onClick={handleSave} loading={saving}>
            Salvar orçamento
          </Button>
        </div>
      </Modal>
    </div>
  )
}
