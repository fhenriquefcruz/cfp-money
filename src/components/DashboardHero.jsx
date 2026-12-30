import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { addMonths, format, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { formatCurrency } from '../utils'
import { Card } from './ui'
import InfoTooltip from './InfoTooltip'
import MonthReportLink from './MonthReportLink'

const arrow =
  'flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10'

const monthName = (date) => format(date, 'MMMM', { locale: ptBR })

function Comparison({ insight, previousMonth }) {
  const delta = insight.comparisonDelta
  if (delta === null) return insight.statusLabel
  if (delta === 0) return `Mesmo resultado de ${previousMonth}`
  return `${formatCurrency(Math.abs(delta))} ${delta > 0 ? 'melhor' : 'pior'} que ${previousMonth}`
}

// O topo do Início: o mês de um lado, o resultado dele do outro e as duas ações principais.
export default function DashboardHero({
  greeting,
  date,
  isCurrentMonth,
  onChange,
  summary,
  insight,
  loading,
  children,
}) {
  const month = monthName(date)
  const ratio = insight.expenseIncomeRatio

  return (
    <Card variant="hero" className="!p-5 sm:!p-8 [&_:focus-visible]:!outline-white">
      <div className="grid gap-x-12 gap-y-5 lg:grid-cols-2 lg:grid-rows-[1fr_auto]">
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-[--hero-text]">{greeting}</p>
          <div className="dashboard-month-nav mt-1 flex min-w-0 items-center justify-between gap-2">
            <h1 className="min-w-0 leading-none text-white">
              <span className="sr-only">Início, </span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={date.getTime()}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.18 }}
                  className="inline-block text-[clamp(1.75rem,9vw,2.5rem)] font-extrabold tracking-[-0.045em] first-letter:uppercase lg:text-[clamp(2.75rem,4.6vw,4rem)]"
                >
                  {month}
                </motion.span>
              </AnimatePresence>
              <span className="sr-only"> de {date.getFullYear()}</span>
            </h1>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => onChange(subMonths(date, 1))}
                className={arrow}
                aria-label="Visualizar mês anterior"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => onChange(addMonths(date, 1))}
                className={arrow}
                aria-label="Visualizar próximo mês"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <p className="mt-1.5 flex h-6 items-center gap-4 text-lg font-semibold tabular-nums text-[--hero-text]">
            <span aria-hidden="true">{date.getFullYear()}</span>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => onChange(new Date())}
                className="min-h-11 text-sm font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
              >
                Voltar para o mês atual
              </button>
            )}
          </p>
        </div>

        <div className="min-w-0 lg:row-span-2 lg:border-l lg:border-white/15 lg:pl-12">
          <div className="flex items-center gap-1.5 text-[15px] font-medium text-[--hero-text]">
            Resultado do mês
            <InfoTooltip
              text="Receitas menos despesas do mês. Cada parcela conta no mês em que você paga. Não é o saldo do banco."
              className="!text-[--hero-text]"
            />
          </div>
          <p className="mt-1 text-[clamp(1.75rem,9vw,2.25rem)] font-extrabold leading-tight tracking-[-0.04em] text-white tabular-nums [overflow-wrap:anywhere] lg:text-[clamp(2.25rem,3.6vw,3rem)]">
            {loading ? '—' : formatCurrency(summary.balance)}
          </p>
          <p
            data-tone={insight.comparisonTone}
            className="text-[13px] font-semibold text-[--hero-text] data-[tone=negative]:text-[--hero-bad] data-[tone=positive]:text-[--hero-good]"
          >
            <Comparison insight={insight} previousMonth={monthName(subMonths(date, 1))} />
          </p>

          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
            <div
              className={`h-full rounded-full ${ratio > 100 ? 'bg-[--hero-bad]' : 'bg-white'}`}
              style={{ width: `${Math.min(100, ratio || 0)}%` }}
            />
          </div>
          <p className="mt-2 text-[13px] text-[--hero-text]">
            {ratio === null ? (
              insight.story
            ) : (
              <>
                Você gastou <strong className="text-white">{ratio}%</strong> do que recebeu
              </>
            )}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-[13px] text-[--hero-text]">
            {[
              ['Receitas', summary.income],
              ['Despesas', summary.expenses],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt>{label}</dt>
                <dd className="text-[clamp(0.8125rem,4vw,1rem)] font-bold tabular-nums text-white [overflow-wrap:anywhere]">
                  {formatCurrency(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex gap-2.5 self-end max-[359px]:flex-col max-[359px]:self-stretch">
          <Link
            to="/transactions?new=1"
            className="flex h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2 text-[13px] font-bold text-[--hero-ink] no-underline hover:bg-[--hero-text] hover:no-underline max-[359px]:flex-none sm:w-[188px] sm:flex-none sm:gap-2 sm:text-sm"
          >
            <Plus size={18} aria-hidden="true" className="shrink-0" />
            Nova transação
          </Link>
          <MonthReportLink
            month={format(date, 'yyyy-MM')}
            monthName={month}
            summary={loading ? {} : summary}
          />
        </div>
      </div>
      {children}
    </Card>
  )
}
