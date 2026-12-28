// src/components/Dashboard.jsx
import React, { Suspense, lazy, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import {
  Wallet,
  Plus,
  ArrowRight,
  Target,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  PiggyBank,
  PieChart,
  LineChart,
  Paperclip,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import {
  useBudgets,
  useCategories,
  useCreditCards,
  useGoals,
  useInvoiceEvents,
  useTransactions,
} from '../contexts/AppContext'
import { Card, Button, ProgressBar, EmptyState } from './ui'
import InfoTooltip from './InfoTooltip'
import CategoryCompositionVisual from './CategoryCompositionVisual'
import CategoryReviewNotice from './CategoryReviewNotice'
import CategoryIcon from './CategoryIcon'
import PageHeader from './PageHeader'
import { categoryAccentStyle, decorateCategoryBreakdown } from '../domain/categoryComposition'
import PaymentControlCard from './PaymentControlCard'
import SummarySection from './SummarySection'
import FinancialHealthScore from './FinancialHealthScore'
import { formatCurrency, formatRelativeDate } from '../utils'
import { getMonthlyFinancialData } from '../domain/monthlyFinance'
import {
  buildCategoryBreakdown,
  buildPeriodResultInsight,
  getCalendarMonthBounds,
  getRecentDashboardTransactions,
} from '../domain/dashboard'
import { getTransactionLedgerDate, getTransactionDateContext } from '../domain/transactionDates'
import { buildCategoryReviewQueue, summarizeCategoryReviews } from '../domain/categoryReview'
import { buildPaymentControlOverview } from '../domain/paymentControl'
import { buildFinancialHealth } from '../domain/financialHealth'
import { budgetMonthKey, buildMonthlyBudgetOverview } from '../domain/budgetPeriods'
import {
  buildSavingsOverview,
  getGoalEffectiveCurrent,
  getSavingsDestinationLabel,
} from '../domain/savings'
import { format, subMonths, addMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'

const DashboardEvolution = lazy(() => import('./DashboardEvolution'))

const TxItem = ({ tx, categories }) => {
  const cat = categories.find((c) => c.id === tx.categoryId)
  const isIncome = tx.type === 'income' && !tx.isSavings
  const dateContext = getTransactionDateContext(tx)
  return (
    <div className="flex items-center gap-3 py-3 border-b border-[--border-subtle] last:border-0">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 ${cat && !tx.isSavings ? 'category-colored-avatar' : 'bg-[--brand-50]'}`}
        style={cat && !tx.isSavings ? categoryAccentStyle(cat) : undefined}
      >
        {tx.isSavings ? (
          <PiggyBank size={18} aria-hidden="true" />
        ) : cat ? (
          <CategoryIcon category={cat} size={18} />
        ) : isIncome ? (
          <Wallet size={18} aria-hidden="true" />
        ) : (
          <CategoryIcon name="Sem categoria" size={18} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="min-w-0 truncate text-sm font-semibold text-[--text-primary]">
            {tx.description || (tx.isSavings ? 'Poupança' : cat?.name) || 'Sem descrição'}
          </p>
          {tx.attachments?.length > 0 && (
            <span
              title={`${tx.attachments.length} comprovante(s) anexado(s)`}
              aria-label={`${tx.attachments.length} comprovante(s) anexado(s)`}
              className="shrink-0 text-[--text-brand]"
            >
              <Paperclip size={13} aria-hidden="true" />
            </span>
          )}
        </div>
        <p className="text-xs text-[--text-tertiary]">
          {formatRelativeDate(getTransactionLedgerDate(tx))}
          {dateContext.hasSeparateAccountingDate ? ` · compra ${dateContext.purchaseLabel}` : ''}
          {cat && !tx.isSavings ? ` · ${cat.name}` : ''}
          {tx.isSavings ? ` · ${getSavingsDestinationLabel(tx)}` : ''}
        </p>
      </div>
      <span
        className={`max-w-[46%] flex-shrink-0 break-words text-right text-xs font-bold tabular-nums [overflow-wrap:anywhere] sm:text-sm ${
          tx.isSavings
            ? tx.savingsMovement === 'withdrawal'
              ? 'text-[--danger-text]'
              : 'text-[--text-brand]'
            : isIncome
              ? 'text-[--success-text]'
              : 'text-[--danger-text]'
        }`}
      >
        {tx.isSavings ? (tx.savingsMovement === 'withdrawal' ? '−' : '+') : isIncome ? '+' : '−'}
        {formatCurrency(tx.amount)}
      </span>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const {
    transactions,
    loading: transactionsLoading,
    getSummary,
    getCategoryTotals,
    getSpendingForecast,
  } = useTransactions()
  const { budgets } = useBudgets()
  const { categories } = useCategories()
  const { creditCards } = useCreditCards()
  const { goals } = useGoals()
  const { invoiceEvents } = useInvoiceEvents()

  const [viewDate, setViewDate] = useState(new Date())
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const rawMonthLabel = format(viewDate, "MMMM 'de' yyyy", { locale: ptBR })
  const monthLabel = rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1)
  const rawCompactMonthLabel = format(viewDate, 'MMMM yyyy', { locale: ptBR })
  const compactMonthLabel =
    rawCompactMonthLabel.charAt(0).toUpperCase() + rawCompactMonthLabel.slice(1)
  const isCurrentMonth = year === new Date().getFullYear() && month === new Date().getMonth()

  const currentSummary = useMemo(() => getSummary(year, month), [year, month, transactions])
  const categoryTotals = useMemo(() => getCategoryTotals(year, month), [year, month, transactions])
  const previousViewDate = useMemo(() => subMonths(viewDate, 1), [year, month])
  const previousSummary = useMemo(
    () => getSummary(previousViewDate.getFullYear(), previousViewDate.getMonth()),
    [previousViewDate, transactions],
  )
  const previousMonthLabel = format(previousViewDate, 'MMMM', { locale: ptBR })
  const previousCategoryTotals = useMemo(
    () => getCategoryTotals(previousViewDate.getFullYear(), previousViewDate.getMonth()),
    [previousViewDate, transactions],
  )
  const categoryBreakdown = useMemo(
    () =>
      decorateCategoryBreakdown(
        buildCategoryBreakdown(categoryTotals, previousCategoryTotals),
        categories,
      ),
    [categoryTotals, previousCategoryTotals, categories],
  )
  const availableMonthCount = useMemo(
    () =>
      new Set(
        transactions
          .map((transaction) => getTransactionLedgerDate(transaction)?.slice(0, 7))
          .filter(Boolean),
      ).size,
    [transactions],
  )
  const forecast = useMemo(() => getSpendingForecast(), [transactions])

  const monthBounds = useMemo(() => getCalendarMonthBounds(viewDate), [year, month])
  const paymentSummary = useMemo(
    () =>
      buildPaymentControlOverview({
        transactions,
        creditCards,
        invoiceEvents,
        bounds: monthBounds,
      }),
    [transactions, creditCards, invoiceEvents, monthBounds],
  )

  const categoryReviews = useMemo(
    () =>
      buildCategoryReviewQueue(
        transactions.filter((transaction) => {
          const activityDate = getTransactionLedgerDate(transaction)
          return activityDate >= monthBounds.start && activityDate <= monthBounds.end
        }),
        categories,
      ),
    [transactions, categories, monthBounds],
  )
  const categoryReviewCount = categoryReviews.length
  const categoryReviewSummary = useMemo(
    () => summarizeCategoryReviews(categoryReviews),
    [categoryReviews],
  )

  const monthTx = useMemo(
    () => getRecentDashboardTransactions(transactions, monthBounds, 5),
    [transactions, monthBounds],
  )

  const savingsOverview = useMemo(
    () => buildSavingsOverview(transactions, monthBounds),
    [transactions, monthBounds],
  )

  const budgetOverview = useMemo(
    () =>
      buildMonthlyBudgetOverview({
        budgets,
        transactions,
        monthKey: budgetMonthKey(viewDate),
        currentMonthKey: budgetMonthKey(),
      }),
    [budgets, transactions, viewDate],
  )

  const budgetAlerts = useMemo(
    () =>
      budgetOverview.items
        .map((item) => ({
          budget: item,
          cat: categories.find((category) => category.id === item.categoryId),
          spent: item.spent,
          pct: item.percent,
        }))
        .filter((item) => item.pct >= 70)
        .sort((first, second) => second.pct - first.pct)
        .slice(0, 3),
    [budgetOverview, categories],
  )

  const healthReport = useMemo(() => {
    const savingRate =
      currentSummary.income > 0 ? (currentSummary.savings / currentSummary.income) * 100 : 0
    const hasBudgets = budgetOverview.items.length > 0
    const budgetsOk = hasBudgets && budgetOverview.items.every((budget) => budget.percent <= 100)

    const report = buildFinancialHealth({
      balance: currentSummary.balance,
      income: currentSummary.income,
      expenses: currentSummary.expenses,
      savingRate,
      hasBudgets,
      budgetsOk,
      overdueCount: paymentSummary.overdueCount,
      categoryReviewCount,
    })

    if (report.nextAction?.to !== '/budgets') return report

    return {
      ...report,
      nextAction: {
        ...report.nextAction,
        to: `/budgets?month=${budgetOverview.monthKey}`,
      },
    }
  }, [currentSummary, budgetOverview, paymentSummary.overdueCount, categoryReviewCount])

  const greeting = () => {
    const h = new Date().getHours()
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  }
  const isLoading = transactionsLoading
  const periodInsight = useMemo(
    () => buildPeriodResultInsight(currentSummary, previousSummary),
    [currentSummary, previousSummary],
  )
  const topCategory = categoryBreakdown[0]
  const freeAmount = Math.max(0, currentSummary.balance - Math.max(0, currentSummary.savings))
  const goalPercent = (goal) =>
    Math.min(100, (getGoalEffectiveCurrent(goal, transactions) / goal.targetAmount) * 100)
  const fade = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }

  return (
    <div
      data-tour="dashboard"
      className="dashboard-premium dashboard-v58 mx-auto min-w-0 max-w-[1680px] space-y-4 pb-24 lg:pb-6"
    >
      <motion.div {...fade}>
        <PageHeader
          className="dashboard-premium__toolbar"
          title="Início"
          subtitle={`${greeting()}, ${user?.displayName?.split(' ')[0] || 'usuário'}`}
          period={
            <div className="dashboard-month-nav flex min-w-0 flex-nowrap items-center gap-1">
              <button
                onClick={() => setViewDate((d) => subMonths(d, 1))}
                className="w-11 h-11 -ml-3 inline-flex items-center justify-center rounded-xl hover:bg-[--bg-hover] text-[--text-tertiary] transition-colors"
                aria-label="Visualizar mês anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="min-w-0 text-xs font-bold text-[--text-secondary] min-[360px]:text-sm sm:text-base">
                <span className="sm:hidden">{compactMonthLabel}</span>
                <span className="hidden sm:inline">{monthLabel}</span>
              </span>
              <button
                onClick={() => setViewDate((d) => addMonths(d, 1))}
                className="w-11 h-11 inline-flex items-center justify-center rounded-xl hover:bg-[--bg-hover] text-[--text-tertiary] transition-colors"
                aria-label="Visualizar próximo mês"
              >
                <ChevronRight size={16} />
              </button>
              {!isCurrentMonth && (
                <button
                  onClick={() => setViewDate(new Date())}
                  className="dashboard-today min-h-11 px-2 text-xs text-[--text-brand] hover:underline"
                >
                  Hoje
                </button>
              )}
            </div>
          }
          actions={
            <>
              <Link
                to="/money"
                className="inline-flex min-h-11 items-center rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
              >
                Money
              </Link>
              <Link to="/transactions" className="dashboard-quick-add w-auto flex-shrink-0">
                <Button
                  variant="primary"
                  icon={<Plus />}
                  size="sm"
                  aria-label="Nova transação"
                  className="dashboard-quick-add__button"
                >
                  <span className="dashboard-quick-add__label">Nova transação</span>
                </Button>
              </Link>
            </>
          }
        />
      </motion.div>

      <motion.div {...fade} transition={{ delay: 0.05 }}>
        <Card variant="hero" className="dashboard-period-summary dashboard-period-hero">
          <div className="dashboard-period-hero__main">
            <div className="dashboard-period-hero__amount">
              <div className="dashboard-period-hero__eyebrow">
                <span>Resultado do período</span>
                <InfoTooltip text="Receitas menos despesas do mês. Compras parceladas entram pelo vencimento de cada parcela. Não representa saldo bancário." />
              </div>
              <p className="dashboard-period-hero__value">
                {isLoading ? '—' : formatCurrency(currentSummary.balance)}
              </p>
              <div className="dashboard-period-hero__context">
                <span className="dashboard-period-hero__status" data-tone={periodInsight.tone}>
                  {periodInsight.statusLabel}
                </span>
                {periodInsight.comparisonDelta !== null && (
                  <span
                    className="dashboard-period-hero__comparison"
                    data-tone={periodInsight.comparisonTone}
                  >
                    {periodInsight.comparisonDelta > 0
                      ? `${formatCurrency(periodInsight.comparisonDelta)} melhor que ${previousMonthLabel}`
                      : periodInsight.comparisonDelta < 0
                        ? `${formatCurrency(Math.abs(periodInsight.comparisonDelta))} pior que ${previousMonthLabel}`
                        : `Mesmo resultado de ${previousMonthLabel}`}
                  </span>
                )}
              </div>
            </div>

            <div className="dashboard-period-hero__signal">
              <p className="dashboard-period-hero__story">
                {periodInsight.expenseIncomeRatio === null ? (
                  periodInsight.story
                ) : (
                  <>
                    Você gastou <strong>{periodInsight.expenseIncomeRatio}%</strong> do que recebeu
                  </>
                )}
              </p>
              <div className="dashboard-period-hero__track" aria-hidden="true">
                <span
                  data-tone={periodInsight.expenseIncomeRatio > 100 ? 'negative' : 'positive'}
                  style={{ width: `${Math.min(100, periodInsight.expenseIncomeRatio || 0)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="dashboard-period-hero__metrics">
            {[
              ['Receitas', currentSummary.income, 'income'],
              ['Despesas', currentSummary.expenses, 'expense'],
            ].map(([label, value, kind]) => (
              <div key={label} className="dashboard-period-metric" data-kind={kind}>
                <p className="dashboard-period-metric__label">
                  <span aria-hidden="true" />
                  {label}
                </p>
                <p className="dashboard-period-metric__value">{formatCurrency(value)}</p>
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Cada bloco responde a uma pergunta em uma linha; o detalhe abre com um toque. */}
      <motion.div className="dashboard-sections" {...fade} transition={{ delay: 0.1 }}>
        <PaymentControlCard summary={paymentSummary} loading={isLoading} />

        <SummarySection
          id="guardado"
          icon={PiggyBank}
          title="Dinheiro guardado"
          summary={isLoading ? '—' : formatCurrency(savingsOverview.totalBalance)}
          className="dashboard-savings-card"
        >
          <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {[
              ['Guardado no mês', savingsOverview.periodNet],
              ['Entrou', savingsOverview.periodDeposits],
              ['Saiu', savingsOverview.periodWithdrawals],
              ['Sobra sem destino', freeAmount],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-[--text-tertiary]">{label}</dt>
                <dd className="text-sm font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
                  {formatCurrency(value)}
                </dd>
              </div>
            ))}
          </dl>
          {savingsOverview.destinations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[--border-default] p-3 text-xs text-[--text-tertiary]">
              Registre uma Poupança e informe o destino para começar a acompanhar suas reservas.
            </div>
          ) : (
            <div className="space-y-2">
              {savingsOverview.destinations.slice(0, 3).map((destination) => (
                <div
                  key={destination.label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[--border-subtle] bg-[--bg-subtle] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[--text-primary]">
                      {destination.destination}
                    </p>
                    <p className="truncate text-xs text-[--text-tertiary]">
                      {destination.institution || 'Instituição não informada'}
                    </p>
                  </div>
                  <span className="flex-shrink-0 text-xs font-black tabular-nums text-[--text-primary]">
                    {formatCurrency(destination.balance)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <Link
            to="/savings"
            className="mt-2 inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
          >
            Abrir reservas
          </Link>
        </SummarySection>

        <SummarySection
          id="gastos"
          icon={PieChart}
          title="Para onde foi o dinheiro"
          summary={
            topCategory
              ? `${topCategory.categoryName}, ${Math.round(topCategory.sharePercent)}% dos gastos`
              : 'Nenhuma despesa no mês'
          }
          help="Parcelas contam no mês em que vencem."
          className="dashboard-spending-composition"
        >
          {categoryReviewCount > 0 && (
            <CategoryReviewNotice summary={categoryReviewSummary} compact />
          )}
          <CategoryCompositionVisual
            items={categoryBreakdown}
            maxVisible={5}
            getHref={(item) =>
              `/transactions?category=${encodeURIComponent(item.categoryId)}&month=${budgetOverview.monthKey}`
            }
          />
        </SummarySection>

        <SummarySection
          id="evolucao"
          icon={LineChart}
          title="Evolução dos meses"
          summary={
            forecast > 0
              ? `Gasto médio de ${formatCurrency(forecast)}`
              : 'Receitas e despesas mês a mês'
          }
          help="A média considera os últimos 3 meses. Toque em um mês para ver os valores."
        >
          <Suspense fallback={<div className="dashboard-evolution-chart" aria-busy="true" />}>
            <DashboardEvolution
              getMonths={(count) => getMonthlyFinancialData(transactions, count, viewDate)}
              monthCount={availableMonthCount}
            />
          </Suspense>
        </SummarySection>

        <SummarySection
          id="metas"
          icon={Target}
          title="Metas"
          summary={
            goals.length === 0
              ? 'Nenhuma meta criada'
              : goals.length === 1
                ? `${goals[0].name}, ${goalPercent(goals[0]).toFixed(0)}%`
                : `${goals.length} em andamento`
          }
        >
          {goals.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-xs text-[--text-tertiary] mb-2">Nenhuma meta</p>
              <Link to="/goals">
                <Button variant="ghost" size="sm" icon={<Plus />}>
                  Criar meta
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {goals.slice(0, 3).map((goal) => {
                const effectiveCurrent = getGoalEffectiveCurrent(goal, transactions)
                const pct = goalPercent(goal)
                return (
                  <div key={goal.id}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-semibold text-[--text-primary] truncate">
                        {goal.emoji} {goal.name}
                      </span>
                      <span className="text-[--text-tertiary] ml-2 flex-shrink-0">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <ProgressBar value={effectiveCurrent} max={goal.targetAmount} animated />
                    <div className="flex justify-between text-xs mt-1 text-[--text-tertiary]">
                      <span>{formatCurrency(effectiveCurrent)}</span>
                      <span>{formatCurrency(goal.targetAmount)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {goals.length > 0 && (
            <Link
              to="/goals"
              className="mt-2 inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
            >
              Ver todas as metas
            </Link>
          )}
        </SummarySection>

        {budgetAlerts.length > 0 && (
          <SummarySection
            id="limites"
            icon={AlertTriangle}
            title="Orçamento"
            tone={budgetAlerts[0].pct > 100 ? 'danger' : 'warning'}
            summary={`${budgetAlerts[0].cat?.name || 'Categoria'} usou ${Math.round(budgetAlerts[0].pct)}% do limite`}
          >
            <div className="space-y-3">
              {budgetAlerts.map(({ budget, cat, spent }) => (
                <div key={budget.id} className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                    style={cat ? categoryAccentStyle(cat) : undefined}
                  >
                    <CategoryIcon category={cat} size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-[--text-primary] truncate">
                        {cat?.name}
                      </span>
                      <span
                        className={
                          spent > budget.amount
                            ? 'text-[--danger-text] font-bold'
                            : 'text-[--text-secondary]'
                        }
                      >
                        {formatCurrency(spent, { compact: true })} /{' '}
                        {formatCurrency(budget.amount, { compact: true })}
                      </span>
                    </div>
                    <ProgressBar value={spent} max={budget.amount} animated />
                  </div>
                </div>
              ))}
            </div>
            <Link
              to="/budgets"
              className="block mt-3 text-xs text-[--text-brand] hover:underline text-center"
            >
              Gerenciar orçamentos
            </Link>
          </SummarySection>
        )}

        {healthReport.score !== null && Number.isFinite(Number(healthReport.score)) && (
          <SummarySection
            id="saude"
            icon={CheckCircle2}
            title="Saúde financeira"
            summary={`${healthReport.score} de 100`}
            help="Considera equilíbrio do mês, reservas, orçamentos e atrasos."
          >
            <FinancialHealthScore report={healthReport} />
          </SummarySection>
        )}

        <Card className="h-full min-w-0">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[--text-primary]">Últimos lançamentos</h2>
            <Link
              to="/transactions"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[--text-brand] hover:underline"
            >
              Ver todos <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </div>
          {monthTx.length === 0 ? (
            <EmptyState
              icon={<Wallet />}
              title="Nenhuma transação no mês"
              description="Adicione transações para visualizar aqui."
              action={
                <Link to="/transactions">
                  <Button variant="primary" icon={<Plus />} size="sm">
                    Adicionar
                  </Button>
                </Link>
              }
            />
          ) : (
            monthTx.map((tx) => <TxItem key={tx.id} tx={tx} categories={categories} />)
          )}
        </Card>
      </motion.div>
    </div>
  )
}
