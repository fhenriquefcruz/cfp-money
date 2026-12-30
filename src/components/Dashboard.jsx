import React, { Suspense, lazy, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import {
  Wallet,
  Plus,
  ArrowRight,
  Target,
  CheckCircle2,
  PiggyBank,
  PieChart,
  LineChart,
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
import CategoryCompositionVisual from './CategoryCompositionVisual'
import BudgetAlertsSection from './BudgetAlertsSection'
import CategoryReviewNotice from './CategoryReviewNotice'
import NextStep from './NextStep'
import RecentTransaction from './RecentTransaction'
import DashboardHero from './DashboardHero'
import { decorateCategoryBreakdown } from '../domain/categoryComposition'
import PaymentControlCard from './PaymentControlCard'
import SummarySection from './SummarySection'
import FinancialHealthScore from './FinancialHealthScore'
import { formatCurrency } from '../utils'
import { getMonthlyFinancialData } from '../domain/monthlyFinance'
import {
  buildCategoryBreakdown,
  buildPeriodResultInsight,
  getCalendarMonthBounds,
  getRecentDashboardTransactions,
} from '../domain/dashboard'
import { getTransactionLedgerDate } from '../domain/transactionDates'
import { buildCategoryReviewQueue, summarizeCategoryReviews } from '../domain/categoryReview'
import { buildNearPayments, buildPaymentControlOverview } from '../domain/paymentControl'
import { buildFinancialHealth } from '../domain/financialHealth'
import { budgetMonthKey, buildMonthlyBudgetOverview } from '../domain/budgetPeriods'
import { buildSavingsOverview, getGoalEffectiveCurrent } from '../domain/savings'
import { subMonths } from 'date-fns'

const DashboardEvolution = lazy(() => import('./DashboardEvolution'))

export default function Dashboard() {
  const { user } = useAuth()
  const {
    transactions,
    loading: transactionsLoading,
    getSummary,
    getCategoryTotals,
    getSpendingForecast,
  } = useTransactions()
  const { budgets, loading: budgetsLoading } = useBudgets()
  const { categories, loading: categoriesLoading } = useCategories()
  const { creditCards, loading: creditCardsLoading } = useCreditCards()
  const { goals, loading: goalsLoading } = useGoals()
  const { invoiceEvents, loading: invoiceEventsLoading } = useInvoiceEvents()

  const [viewDate, setViewDate] = useState(new Date())
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const isCurrentMonth = year === new Date().getFullYear() && month === new Date().getMonth()

  const currentSummary = useMemo(() => getSummary(year, month), [year, month, transactions])
  const categoryTotals = useMemo(() => getCategoryTotals(year, month), [year, month, transactions])
  const previousViewDate = useMemo(() => subMonths(viewDate, 1), [year, month])
  const previousSummary = useMemo(
    () => getSummary(previousViewDate.getFullYear(), previousViewDate.getMonth()),
    [previousViewDate, transactions],
  )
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

  const nearPayments = useMemo(
    () => buildNearPayments({ transactions, creditCards, invoiceEvents }),
    [transactions, creditCards, invoiceEvents],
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
    () => getRecentDashboardTransactions(transactions, monthBounds, 3),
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

  // A maior já está no próximo passo do mês atual.
  const otherBudgetAlerts = isCurrentMonth ? budgetAlerts.slice(1) : budgetAlerts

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
  const openGoals = goals.filter((goal) => goalPercent(goal) < 100)
  const fade = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }

  return (
    <div
      data-tour="dashboard"
      className="dashboard-premium dashboard-v58 mx-auto min-w-0 max-w-[1680px] space-y-4 pb-24 lg:pb-6"
    >
      <motion.div {...fade}>
        <DashboardHero
          greeting={`${greeting()}, ${user?.displayName?.split(' ')[0] || 'usuário'}`}
          date={viewDate}
          isCurrentMonth={isCurrentMonth}
          onChange={setViewDate}
          summary={currentSummary}
          insight={periodInsight}
          loading={isLoading}
        >
          {isCurrentMonth && (
            <NextStep
              transactions={transactions}
              loading={
                transactionsLoading ||
                budgetsLoading ||
                categoriesLoading ||
                creditCardsLoading ||
                goalsLoading ||
                invoiceEventsLoading
              }
              paymentSummary={nearPayments}
              budgetAlerts={budgetAlerts}
              balance={currentSummary.balance}
              healthReport={healthReport}
              goals={goals}
              categoryReviewCount={categoryReviewCount}
            />
          )}
        </DashboardHero>
      </motion.div>

      {/* Cada bloco responde a uma pergunta em uma linha; o detalhe abre com um toque. */}
      <motion.div className="dashboard-sections" {...fade} transition={{ delay: 0.1 }}>
        <PaymentControlCard
          month={budgetOverview.monthKey}
          summary={paymentSummary}
          loading={isLoading}
        />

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
          notice={
            categoryReviewCount > 0
              ? `${categoryReviewCount} ${categoryReviewCount === 1 ? 'lançamento' : 'lançamentos'} com categoria para conferir`
              : undefined
          }
          help="Parcelas contam no mês em que vencem."
          className="dashboard-spending-composition"
        >
          <CategoryCompositionVisual
            items={categoryBreakdown}
            maxVisible={5}
            getHref={(item) =>
              `/transactions?category=${encodeURIComponent(item.categoryId)}&month=${budgetOverview.monthKey}`
            }
          />
          {categoryReviewCount > 0 && <CategoryReviewNotice summary={categoryReviewSummary} />}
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
              : openGoals.length === 0
                ? goals.length === 1
                  ? 'Meta concluída'
                  : `${goals.length} metas concluídas`
                : openGoals.length === 1
                  ? `${openGoals[0].name}, ${goalPercent(openGoals[0]).toFixed(0)}%`
                  : `${openGoals.length} em andamento`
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
              {(openGoals.length ? openGoals : goals).slice(0, 3).map((goal) => {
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

        {otherBudgetAlerts.length > 0 && <BudgetAlertsSection alerts={otherBudgetAlerts} />}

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
            monthTx.map((tx) => <RecentTransaction key={tx.id} tx={tx} categories={categories} />)
          )}
        </Card>
      </motion.div>
    </div>
  )
}
