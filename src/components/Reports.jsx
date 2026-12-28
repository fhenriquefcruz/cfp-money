// src/components/Reports.jsx
import React, { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  Download,
  FileText,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  ArrowLeftRight,
  AlertTriangle,
} from 'lucide-react'
import { useCategories, useTransactions } from '../contexts/AppContext'
import { Card, Button } from './ui'
import CategoryCompositionVisual from './CategoryCompositionVisual'
import MoneyValue from './MoneyValue'
import MonthPicker from './MonthPicker'
import { categoryCompositionFromTransactions } from '../domain/categoryComposition'
import { formatCurrency, exportToCSV, exportToPDF } from '../utils'
import { barSeries, lineSeries } from '../config/chartSeries'
import { getMonthlyFinancialData } from '../domain/monthlyFinance'
import PremiumGate from './PremiumGate'
import InfoTooltip from './InfoTooltip'
import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getTransactionLedgerDate } from '../domain/transactionDates'
import { buildSavingsOverview, getSavingsSignedAmount } from '../domain/savings'

const isEffective = (transaction) =>
  transaction.paymentStatus !== 'cancelled' &&
  transaction.flowType !== 'transfer' &&
  transaction.kind !== 'transfer'

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-[--bg-elevated] border border-[--border-default] rounded-xl p-3 shadow-xl text-xs">
      <p className="font-bold text-[--text-secondary] mb-2">{label}</p>
      {payload.map((e, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: e.color }} />
          <span className="text-[--text-secondary]">{e.name}:</span>
          <MoneyValue
            value={e.value}
            kind={
              /receita/i.test(e.name) ? 'income' : /despesa/i.test(e.name) ? 'expense' : 'neutral'
            }
            className="font-bold"
          />
        </div>
      ))}
    </div>
  )
}

function KPI({ label, value, sub, color, icon, tooltip }) {
  return (
    <div className="aurora-card report-kpi flex min-w-0 items-center gap-3 rounded-3xl p-4">
      <div
        className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <p className="text-xs text-[--text-tertiary]">{label}</p>
          {tooltip && <InfoTooltip text={tooltip} size={11} />}
        </div>
        <p className="report-kpi__value">{value}</p>
        {sub && <p className="text-xs text-[--text-tertiary]">{sub}</p>}
      </div>
    </div>
  )
}

function SavingRateBadge({ rate, period }) {
  const color = `var(--${rate >= 20 ? 'success' : rate >= 10 ? 'warning' : 'danger'}-text)`
  const label = rate >= 20 ? 'Ótimo' : rate >= 10 ? 'Razoável' : 'Atenção'
  const RateIcon = rate >= 20 ? TrendingUp : AlertTriangle
  return (
    <div className="aurora-card reports-saving-rate flex min-w-0 items-center gap-2 rounded-3xl p-3 sm:p-4">
      <div className="flex-1">
        <p className="text-xs font-bold text-[--text-primary]">Taxa de poupança · {period} meses</p>
        <p className="text-xs font-bold" style={{ color }}>
          <RateIcon size={14} className="mr-1 inline-block align-text-bottom" aria-hidden="true" />
          {label}
        </p>
        <p className="text-xs text-[--text-tertiary]">
          Poupado líquido (aportes menos retiradas) dividido pelas receitas do período.
        </p>
      </div>
      <p className="text-2xl font-black" style={{ color }}>
        {rate.toFixed(1).replace('.', ',')}%
      </p>
    </div>
  )
}

function ReportsContent() {
  const { transactions, getSummary } = useTransactions()
  const { categories } = useCategories()
  const [searchParams] = useSearchParams()
  const requestedMonth = searchParams.get('month')
  const initialMonth = /^\d{4}-\d{2}$/.test(requestedMonth || '')
    ? requestedMonth
    : format(new Date(), 'yyyy-MM')
  const [period, setPeriod] = useState(6)
  const [referenceMonth, setReferenceMonth] = useState(initialMonth)
  const [exporting, setExporting] = useState(false)
  const requestedTab = searchParams.get('tab')
  const [tab, setTab] = useState(
    ['overview', 'categories', 'savings'].includes(requestedTab) ? requestedTab : 'overview',
  ) // 'overview' | 'categories' | 'savings'

  const referenceDate = useMemo(() => new Date(referenceMonth + '-01T00:00:00'), [referenceMonth])
  const periodStart = format(startOfMonth(subMonths(referenceDate, period - 1)), 'yyyy-MM-dd')
  const periodEnd = format(endOfMonth(referenceDate), 'yyyy-MM-dd')
  const reportTransactions = useMemo(
    () =>
      transactions.filter((transaction) => {
        if (!isEffective(transaction)) return false
        const activityDate = getTransactionLedgerDate(transaction)
        return activityDate >= periodStart && activityDate <= periodEnd
      }),
    [transactions, periodStart, periodEnd],
  )

  const savingsOverview = useMemo(
    () =>
      buildSavingsOverview(transactions, {
        start: periodStart,
        end: periodEnd,
      }),
    [transactions, periodStart, periodEnd],
  )

  const periodTotals = useMemo(() => {
    let income = 0
    let expenses = 0

    for (let index = 0; index < period; index += 1) {
      const date = subMonths(referenceDate, index)
      const summary = getSummary(date.getFullYear(), date.getMonth())
      income += summary.income
      expenses += summary.expenses
    }

    const savings = savingsOverview.periodNet
    const balance = income - expenses
    const avg = expenses / (period || 1)
    const savingRate = income > 0 ? (savings / income) * 100 : 0

    return {
      income,
      expenses,
      balance,
      avg,
      savingRate,
      savings,
      savingsDeposits: savingsOverview.periodDeposits,
      savingsWithdrawals: savingsOverview.periodWithdrawals,
    }
  }, [period, getSummary, referenceDate, savingsOverview])

  const monthlyData = useMemo(
    () => getMonthlyFinancialData(transactions, period, referenceDate),
    [transactions, period, referenceDate],
  )

  // Dados de poupança mês a mês
  const savingsMonthly = useMemo(() => {
    return Array.from({ length: period }, (_, i) => {
      const d = subMonths(referenceDate, period - 1 - i)
      const label = format(d, 'MMM', { locale: ptBR })
      const from = format(d, 'yyyy-MM-01')
      const to = format(new Date(d.getFullYear(), d.getMonth() + 1, 0), 'yyyy-MM-dd')
      const value = transactions
        .filter((t) => {
          if (!t.isSavings || !isEffective(t)) return false
          const activityDate = getTransactionLedgerDate(t)
          return activityDate >= from && activityDate <= to
        })
        .reduce((s, t) => s + getSavingsSignedAmount(t), 0)
      return { month: label, value }
    })
  }, [transactions, period, referenceDate])

  const categoryData = useMemo(
    () => categoryCompositionFromTransactions(reportTransactions, categories),
    [reportTransactions, categories],
  )

  const hasTx = reportTransactions.length > 0

  const handleExportPDF = async () => {
    setExporting(true)
    try {
      await exportToPDF(reportTransactions, periodTotals)
    } catch (e) {
      console.error(e)
    } finally {
      setExporting(false)
    }
  }

  const TABS = [
    { id: 'overview', label: 'Visão Geral' },
    { id: 'categories', label: 'Categorias' },
    { id: 'savings', label: 'Poupança' },
  ]

  return (
    <div
      data-tour="reports"
      className="reports-premium mx-auto min-w-0 max-w-[1600px] space-y-4 pb-24 sm:space-y-5 lg:pb-6"
    >
      {/* Header */}
      <div className="reports-premium__header flex grid-cols-1 flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[--text-primary]">Relatórios</h1>
          <p className="text-xs text-[--text-tertiary] mt-0.5">Análise do seu período financeiro</p>
        </div>
        <div className="reports-premium__filters grid w-full min-w-0 grid-cols-1 gap-2 rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-3 min-[420px]:grid-cols-2 xl:w-[560px] xl:min-w-[560px] xl:grid-cols-[180px_160px_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-1 text-xs text-[--text-tertiary]">
            <span>Mês final</span>
            <MonthPicker
              value={referenceMonth}
              onChange={setReferenceMonth}
              label="Mês final do relatório"
            />
          </div>
          <div className="grid min-w-0 gap-1 text-xs text-[--text-tertiary]">
            <span>Período analisado</span>
            <div
              className="grid min-h-11 grid-cols-3 gap-1 rounded-xl border border-[--border-default] bg-[--bg-elevated] p-1"
              role="group"
              aria-label="Período do relatório"
            >
              {[3, 6, 12].map((months) => (
                <button
                  key={months}
                  type="button"
                  onClick={() => setPeriod(months)}
                  aria-pressed={period === months}
                  className={`rounded-lg px-1 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[--brand-500] ${period === months ? 'bg-[--brand-600] text-[--on-primary]' : 'text-[--text-secondary] hover:bg-[--bg-hover]'}`}
                >
                  {months}m
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-full grid grid-cols-2 gap-2 xl:col-span-1 xl:self-end">
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              icon={<Download size={14} />}
              onClick={() => exportToCSV(reportTransactions)}
              disabled={!hasTx}
            >
              CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="w-full"
              icon={<FileText size={14} />}
              onClick={handleExportPDF}
              loading={exporting}
              disabled={!hasTx}
            >
              {exporting ? 'Gerando...' : 'PDF'}
            </Button>
          </div>
        </div>
      </div>

      {!hasTx ? (
        <Card>
          <div className="text-center py-16">
            <TrendingUp
              size={36}
              className="mx-auto mb-3 text-[--text-tertiary]"
              aria-hidden="true"
            />
            <p className="text-base font-bold text-[--text-primary] mb-1">
              Nenhuma transação no período
            </p>
            <p className="text-sm text-[--text-tertiary]">
              Selecione outro mês final ou registre transações para esse período.
            </p>
          </div>
        </Card>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4">
            <KPI
              label="Receitas"
              value={formatCurrency(periodTotals.income)}
              color="var(--success-icon)"
              icon={<TrendingUp size={16} />}
              tooltip="Total de entradas no período."
            />
            <KPI
              label="Despesas"
              value={formatCurrency(periodTotals.expenses)}
              color="var(--danger-icon)"
              icon={<TrendingDown size={16} />}
              tooltip="Total de saídas no período."
            />
            <KPI
              label="Resultado"
              value={formatCurrency(periodTotals.balance)}
              color={periodTotals.balance >= 0 ? 'var(--brand-500)' : 'var(--danger-icon)'}
              icon={<ArrowLeftRight size={16} />}
              tooltip="Receitas menos despesas."
            />
            <KPI
              label="Poupado no período"
              value={formatCurrency(periodTotals.savings)}
              color="var(--brand-500)"
              icon={<PiggyBank size={16} />}
              tooltip="Aportes menos retiradas de Poupança no período."
            />
          </div>

          {/* Taxa de poupança */}
          {periodTotals.income > 0 && (
            <SavingRateBadge rate={periodTotals.savingRate} period={period} />
          )}

          {/* Tabs */}
          <div className="reports-premium__tabs scrollbar-none flex min-w-0 snap-x gap-1 overflow-x-auto rounded-2xl bg-[--bg-hover] p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`min-w-[112px] flex-1 snap-start whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-150
                  ${
                    tab === t.id
                      ? 'bg-[--segment-active] text-[--text-primary] shadow-sm'
                      : 'text-[--text-tertiary] hover:text-[--text-secondary]'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Visão Geral */}
          {tab === 'overview' && (
            <div className="space-y-4">
              <Card>
                <div className="flex items-center gap-2 mb-4">
                  <h3 className="text-sm font-bold text-[--text-primary]">Receitas vs Despesas</h3>
                  <InfoTooltip text="Comparativo mensal. Barras verdes = entradas, vermelhas = saídas." />
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={monthlyData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-subtle)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={72}
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrency(v, { compact: true })}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(name) => <span className="text-[--text-secondary]">{name}</span>}
                    />
                    <Bar
                      dataKey="income"
                      name="Receitas"
                      fill="var(--success-icon)"
                      {...barSeries()}
                    />
                    <Bar
                      dataKey="expenses"
                      name="Despesas"
                      fill="var(--danger-icon)"
                      {...barSeries()}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card>
                <div className="flex items-center gap-2 mb-4">
                  <h3 className="text-sm font-bold text-[--text-primary]">Resultado mês a mês</h3>
                  <InfoTooltip text="Linha abaixo de zero = despesas superaram receitas naquele mês." />
                </div>
                <ResponsiveContainer width="100%" height={160}>
                  <AreaChart data={monthlyData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                    <defs>
                      <linearGradient id="balG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--brand-500)" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="var(--brand-500)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-subtle)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={72}
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCurrency(v, { compact: true })}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      {...lineSeries()}
                      dataKey="balance"
                      name="Resultado"
                      stroke="var(--brand-500)"
                      strokeWidth={2.5}
                      fill="url(#balG)"
                      dot={{ r: 4, fill: 'var(--brand-500)' }}
                      activeDot={{ r: 6 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>

              {/* Média por mês */}
              <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2">
                <Card>
                  <p className="text-xs text-[--text-tertiary] mb-1 flex items-center gap-1">
                    Gasto médio mensal{' '}
                    <InfoTooltip text="Média de despesas por mês no período." size={11} />
                  </p>
                  <p className="text-xl font-black text-[--danger-text]">
                    {formatCurrency(periodTotals.avg)}
                  </p>
                  <p className="text-xs text-[--text-tertiary] mt-0.5">por mês</p>
                </Card>
                <Card>
                  <p className="text-xs text-[--text-tertiary] mb-1 flex items-center gap-1">
                    Poupado por mês{' '}
                    <InfoTooltip
                      text="Média da poupança líquida (aportes menos retiradas) por mês."
                      size={11}
                    />
                  </p>
                  <p className="text-xl font-black text-[--text-brand]">
                    {formatCurrency(periodTotals.savings / period)}
                  </p>
                  <p className="text-xs text-[--text-tertiary] mt-0.5">em média</p>
                </Card>
              </div>
            </div>
          )}

          {/* Categorias */}
          {tab === 'categories' && (
            <div className="space-y-4">
              {categoryData.length === 0 ? (
                <Card>
                  <p className="text-center text-sm text-[--text-tertiary] py-10">
                    Nenhuma despesa no período.
                  </p>
                </Card>
              ) : (
                <>
                  <Card>
                    <CategoryCompositionVisual items={categoryData} maxVisible={5} />
                  </Card>
                </>
              )}
            </div>
          )}

          {/* Poupança */}
          {tab === 'savings' && (
            <div className="space-y-4">
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                <Card>
                  <p className="text-xs text-[--text-tertiary]">Total reservado</p>
                  <p className="mt-1 text-2xl font-black text-[--text-primary]">
                    {formatCurrency(savingsOverview.totalBalance)}
                  </p>
                  <p className="mt-1 text-xs text-[--text-tertiary]">
                    Saldo histórico: depósitos menos retiradas.
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[--text-tertiary]">Aportes no período</p>
                  <p className="mt-1 text-2xl font-black text-[--success-text]">
                    {formatCurrency(periodTotals.savingsDeposits)}
                  </p>
                  <p className="mt-1 text-xs text-[--text-tertiary]">
                    Valores direcionados às suas reservas.
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[--text-tertiary]">Retiradas no período</p>
                  <p className="mt-1 text-2xl font-black text-[--danger-text]">
                    {formatCurrency(periodTotals.savingsWithdrawals)}
                  </p>
                  <p className="mt-1 text-xs text-[--text-tertiary]">
                    Saídas registradas de reservas.
                  </p>
                </Card>
              </div>

              <Card>
                <div className="mb-4">
                  <h3 className="text-sm font-bold text-[--text-primary]">
                    Onde seu dinheiro está
                  </h3>
                  <p className="mt-1 text-xs text-[--text-tertiary]">
                    Distribuição atual das reservas por destino e instituição.
                  </p>
                </div>
                {savingsOverview.destinations.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[--text-tertiary]">
                    Os lançamentos antigos continuam preservados como “Reserva não classificada”.
                    Novas poupanças podem informar destino e instituição.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {savingsOverview.destinations.map((destination) => {
                      const share =
                        savingsOverview.totalBalance > 0
                          ? (destination.balance / savingsOverview.totalBalance) * 100
                          : 0
                      return (
                        <div key={destination.label}>
                          <div className="flex items-start justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[--text-primary]">
                                {destination.destination}
                              </p>
                              <p className="truncate text-xs text-[--text-tertiary]">
                                {destination.institution || 'Instituição não informada'}
                                {destination.goalIds.length
                                  ? ` · ${destination.goalIds.length} meta${destination.goalIds.length === 1 ? '' : 's'} vinculada${destination.goalIds.length === 1 ? '' : 's'}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex-shrink-0 text-right">
                              <p className="font-black text-[--text-primary]">
                                {formatCurrency(destination.balance)}
                              </p>
                              <p className="text-xs text-[--text-tertiary]">
                                {share.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                              </p>
                            </div>
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[--bg-hover]">
                            <div
                              className="h-full rounded-full bg-[--brand-500]"
                              style={{ width: `${Math.min(100, share)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </Card>

              <Card>
                <div className="flex items-center gap-2 mb-4">
                  <PiggyBank size={16} className="text-[--brand-500]" />
                  <h3 className="text-sm font-bold text-[--text-primary]">Evolução da Poupança</h3>
                  <InfoTooltip text="Poupança líquida por mês: aportes menos retiradas." />
                </div>
                {periodTotals.savingsDeposits === 0 && periodTotals.savingsWithdrawals === 0 ? (
                  <div className="text-center py-8">
                    <PiggyBank
                      size={30}
                      className="mx-auto mb-2 text-[--text-tertiary]"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-bold text-[--text-primary]">
                      Nenhum movimento de poupança
                    </p>
                    <p className="text-xs text-[--text-tertiary] mt-1">
                      Adicione uma transação do tipo "Poupança" para começar a acompanhar.
                    </p>
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart
                        data={savingsMonthly}
                        margin={{ top: 5, right: 5, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="var(--border-subtle)"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="month"
                          tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          width={72}
                          tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => formatCurrency(v, { compact: true })}
                        />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar
                          dataKey="value"
                          name="Poupança"
                          fill="var(--brand-500)"
                          {...barSeries()}
                        />
                      </BarChart>
                    </ResponsiveContainer>

                    <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2">
                      <div className="text-center p-3 bg-[--brand-50] rounded-xl border border-[--brand-200]">
                        <p className="text-xs text-[--brand-600] mb-0.5">Poupança líquida</p>
                        <p className="text-xl font-black text-[--brand-700]">
                          {formatCurrency(periodTotals.savings)}
                        </p>
                      </div>
                      <div className="text-center p-3 bg-[--brand-50] rounded-xl border border-[--brand-200]">
                        <p className="text-xs text-[--brand-600] mb-0.5">Média mensal</p>
                        <p className="text-xl font-black text-[--brand-700]">
                          {formatCurrency(periodTotals.savings / period)}
                        </p>
                      </div>
                    </div>

                    {/* Progresso em relação à receita */}
                    <div className="mt-4 p-3 bg-[--bg-subtle] rounded-xl">
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-[--text-secondary]">Poupado vs Receita total</span>
                        <span className="font-bold text-[--text-primary]">
                          {periodTotals.income > 0
                            ? ((periodTotals.savings / periodTotals.income) * 100)
                                .toFixed(1)
                                .replace('.', ',')
                            : 0}
                          %
                        </span>
                      </div>
                      <div className="h-2 bg-[--bg-hover] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[--brand-500] rounded-full transition-all duration-700"
                          style={{
                            width: `${Math.min(100, periodTotals.income > 0 ? (periodTotals.savings / periodTotals.income) * 100 : 0)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Reports() {
  return (
    <PremiumGate feature="Relatórios">
      <ReportsContent />
    </PremiumGate>
  )
}
