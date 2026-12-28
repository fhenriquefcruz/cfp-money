import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { ArrowRight } from 'lucide-react'
import MoneyValue from './MoneyValue'
import { lineSeries } from '../config/chartSeries'
import { formatCurrency } from '../utils'

const formatAxisCurrency = (value) =>
  `R$ ${new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    compactDisplay: 'long',
    maximumFractionDigits: 1,
  }).format(Number(value) || 0)}`

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-[--bg-elevated] border border-[--border-default] rounded-xl p-3 shadow-lg">
      <p className="text-xs font-semibold text-[--text-secondary] mb-2">{label}</p>
      {payload.map((e, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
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

// Fica fora da tela inicial: o gráfico só é baixado quando a pessoa abre a seção.
export default function DashboardEvolution({ getMonths, monthCount }) {
  const [trendMonths, setTrendMonths] = useState(6)
  const [trendView, setTrendView] = useState('flow')
  const [selectedMonthKey, setSelectedMonthKey] = useState('')
  const monthlyData = getMonths(trendMonths)
  const selectedTrend =
    monthlyData.find((item) => item.monthKey === selectedMonthKey) || monthlyData.at(-1) || null

  return (
    <div className="dashboard-finance-chart">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div
          className="inline-flex rounded-xl border border-[--border-default] bg-[--bg-subtle] p-1"
          aria-label="Visualização da evolução financeira"
        >
          {[
            ['flow', 'Fluxo'],
            ['result', 'Resultado'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTrendView(value)}
              aria-pressed={trendView === value}
              className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-colors ${
                trendView === value
                  ? 'bg-[--bg-elevated] text-[--text-primary] shadow-sm'
                  : 'text-[--text-tertiary] hover:text-[--text-primary]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex rounded-xl border border-[--border-default] bg-[--bg-subtle] p-1"
          aria-label="Período da evolução financeira"
        >
          {[6, 12].map((months) => {
            const disabled = months === 12 && monthCount < 12
            return (
              <button
                key={months}
                type="button"
                disabled={disabled}
                onClick={() => setTrendMonths(months)}
                aria-pressed={trendMonths === months}
                className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  trendMonths === months
                    ? 'bg-[--bg-elevated] text-[--text-primary] shadow-sm'
                    : 'text-[--text-tertiary] hover:text-[--text-primary]'
                }`}
              >
                {months}m
              </button>
            )
          })}
        </div>
      </div>
      <div className="dashboard-evolution-legend mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[--text-secondary]">
        {trendView === 'flow' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <i className="dashboard-series-dot dashboard-series-dot--income" /> Receitas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="dashboard-series-dot dashboard-series-dot--expense" /> Despesas
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <i className="dashboard-series-dot dashboard-series-dot--result" /> Resultado líquido
          </span>
        )}
      </div>
      <div className="dashboard-evolution-chart -mx-1 rounded-2xl">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={monthlyData} margin={{ top: 12, right: 10, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="dashboardIncomeGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--success-icon)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--success-icon)" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="dashboardExpenseGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--danger-icon)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--danger-icon)" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="dashboardResultGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand-500)" stopOpacity={0.24} />
                <stop offset="100%" stopColor="var(--brand-500)" stopOpacity={0.015} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 7" stroke="var(--border-subtle)" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 10, fill: 'var(--text-tertiary)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: 'var(--text-tertiary)' }}
              axisLine={false}
              tickLine={false}
              width={72}
              tickFormatter={formatAxisCurrency}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--border-default)' }} />
            {trendView === 'flow' ? (
              <>
                <Area
                  {...lineSeries()}
                  dataKey="income"
                  name="Receitas"
                  stroke="var(--success-icon)"
                  strokeWidth={2.5}
                  fill="url(#dashboardIncomeGradient)"
                />
                <Area
                  {...lineSeries()}
                  dataKey="expenses"
                  name="Despesas"
                  stroke="var(--danger-icon)"
                  strokeWidth={2.5}
                  fill="url(#dashboardExpenseGradient)"
                />
              </>
            ) : (
              <Area
                {...lineSeries()}
                dataKey="balance"
                name="Resultado"
                stroke="var(--brand-500)"
                strokeWidth={2.75}
                fill="url(#dashboardResultGradient)"
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div
        className="dashboard-finance-chart__month-selector scrollbar-none mt-3 flex gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label="Selecionar mês da evolução financeira"
      >
        {monthlyData.map((item) => (
          <button
            key={item.monthKey}
            type="button"
            onClick={() => setSelectedMonthKey(item.monthKey)}
            aria-pressed={selectedTrend?.monthKey === item.monthKey}
            className={`min-h-9 flex-shrink-0 rounded-full border px-3 text-xs font-bold transition-colors ${
              selectedTrend?.monthKey === item.monthKey
                ? 'border-[--brand-300] bg-[--brand-50] text-[--text-primary]'
                : 'border-[--border-subtle] bg-[--bg-subtle] text-[--text-tertiary] hover:bg-[--bg-hover]'
            }`}
          >
            {item.month}
          </button>
        ))}
      </div>

      {selectedTrend && (
        <div className="dashboard-finance-chart__selected mt-3 grid gap-3 rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-black text-[--text-primary]">{selectedTrend.fullMonth}</p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[--text-tertiary]">
              <span>Receitas {formatCurrency(selectedTrend.income)}</span>
              <span>Despesas {formatCurrency(selectedTrend.expenses)}</span>
              <strong
                className={
                  selectedTrend.balance >= 0 ? 'text-[--success-text]' : 'text-[--danger-text]'
                }
              >
                Resultado {formatCurrency(selectedTrend.balance)}
              </strong>
            </div>
          </div>
          <Link
            to={`/transactions?month=${selectedTrend.monthKey}`}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover]"
          >
            Ver lançamentos
            <ArrowRight size={12} />
          </Link>
        </div>
      )}
    </div>
  )
}
