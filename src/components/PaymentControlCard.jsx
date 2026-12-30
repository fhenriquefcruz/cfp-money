import React from 'react'
import { Link } from 'react-router-dom'
import { formatCurrency } from '../utils'
import { ReceiptIcon } from './icons'
import PaymentCalendar, { DAY_STATES, DayMark } from './PaymentCalendar'
import SummarySection from './SummarySection'

function comparisonLabel(comparison = {}) {
  const percent = comparison.committedDeltaPercent

  if (percent === null || percent === undefined) return null
  if (percent === 0) return 'Mesmo total do mês anterior'

  const absolute = Math.abs(percent).toLocaleString('pt-BR', {
    maximumFractionDigits: 2,
  })

  return `${absolute}% ${percent > 0 ? 'acima' : 'abaixo'} do mês anterior`
}

const monthName = (month) => {
  const name = new Date(`${month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' })
  return name[0].toUpperCase() + name.slice(1)
}

const toConfirm = (count) =>
  `${count} ${count === 1 ? 'conta para confirmar' : 'contas para confirmar'}`

export default function PaymentControlCard({ summary, month, onPay, loading = false }) {
  const committedAmount = summary.committedAmount ?? summary.totalAmount ?? 0
  const paidAmount = summary.paidAmount ?? 0
  const toPayAmount =
    summary.toPayAmount ?? (summary.pendingAmount ?? 0) + (summary.overdueAmount ?? 0)
  const overdueAmount = summary.overdueAmount ?? 0
  const dueNext7DaysAmount = summary.dueNext7DaysAmount ?? 0
  const unknownAmount = summary.unknownAmount ?? 0
  const unknownCount = summary.unknownCount ?? 0
  const comparison = comparisonLabel(summary.comparison)

  const unconfirmed = `${toConfirm(unknownCount)}, ${formatCurrency(unknownAmount)}`

  // A linha fechada mostra o que mais precisa de atenção, nesta ordem.
  const [headline, tone] = loading
    ? ['—']
    : overdueAmount > 0
      ? [`${formatCurrency(overdueAmount)} em atraso`, 'danger']
      : toPayAmount > 0
        ? [`${formatCurrency(toPayAmount)} a pagar`]
        : unknownCount > 0
          ? [unconfirmed, 'warning']
          : summary.totalCount > 0
            ? [`${monthName(month)} fechado, tudo pago`]
            : ['Nenhuma conta neste mês']

  // Funciona como legenda da folhinha: a mesma marca dos dias, com o valor de cada estado.
  const amounts = [
    ['paid', 'Pago', paidAmount],
    // O atraso tem linha própria; somar aqui contaria duas vezes.
    ['pending', 'A pagar', Math.round((toPayAmount - overdueAmount) * 100) / 100],
    ['overdue', 'Em atraso', overdueAmount],
    ['unknown', 'Falta confirmar', unknownAmount],
  ].filter(([, , value]) => value > 0)

  return (
    <SummarySection
      id="contas"
      icon={ReceiptIcon}
      title="Contas do mês"
      summary={headline}
      tone={tone}
      notice={unknownCount > 0 && headline !== unconfirmed ? unconfirmed : undefined}
      className="payment-control-card"
      collapsible={false}
    >
      <PaymentCalendar bills={summary.bills || []} month={month} onPay={onPay} />

      {amounts.length > 1 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 border-t min-[360px]:gap-x-4 border-[--border-subtle] pt-3">
          {amounts.map(([state, label, value]) => (
            <div key={label} className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${DAY_STATES[state].look}`}
              >
                <DayMark state={state} />
              </span>
              <div className="min-w-0">
                <dt className="text-xs text-[--text-tertiary]">{label}</dt>
                <dd className="text-[clamp(0.75rem,3.6vw,0.875rem)] font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
                  {formatCurrency(value)}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-xs text-[--text-tertiary]">
        {summary.totalCount > 0
          ? `${summary.paidCount} de ${summary.totalCount} contas pagas, total de ${formatCurrency(committedAmount)}`
          : 'As contas que você cadastrar aparecem no dia em que vencem.'}
        {comparison && summary.totalCount > 0 && `. ${comparison}`}
      </p>

      {dueNext7DaysAmount > 0 && (
        <p className="mt-1 text-xs text-[--text-secondary]">
          Vence nos próximos 7 dias:{' '}
          <strong className="tabular-nums">{formatCurrency(dueNext7DaysAmount)}</strong>
        </p>
      )}

      <Link
        to={month ? `/transactions?month=${month}` : '/transactions'}
        className="mt-auto inline-flex min-h-11 items-center self-start pt-2 text-xs font-bold text-[--text-brand] hover:underline"
      >
        {summary.paidCount === summary.totalCount ? 'Ver lançamentos' : 'Ver lançamentos e pagar'}
      </Link>
    </SummarySection>
  )
}
