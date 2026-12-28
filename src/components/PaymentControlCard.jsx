import React from 'react'
import { CheckCircle2, Clock3, ReceiptText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatCurrency } from '../utils'
import SummarySection from './SummarySection'
import { ProgressBar } from './ui'

function comparisonLabel(comparison = {}) {
  const percent = comparison.committedDeltaPercent

  if (percent === null || percent === undefined) return null
  if (percent === 0) return 'Mesmo total do mês anterior'

  const absolute = Math.abs(percent).toLocaleString('pt-BR', {
    maximumFractionDigits: 2,
  })

  return `${absolute}% ${percent > 0 ? 'acima' : 'abaixo'} do mês anterior`
}

const toConfirm = (count) =>
  `${count} ${count === 1 ? 'conta para confirmar' : 'contas para confirmar'}`

export default function PaymentControlCard({ summary, month, loading = false }) {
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
            ? ['Tudo pago']
            : ['Nenhuma conta neste mês']

  const amounts = [
    ['Total', committedAmount, 'text-[--text-primary]'],
    ['Pago', paidAmount, 'text-[--success-text]', CheckCircle2],
    ['A pagar', toPayAmount, 'text-[--warning-text]', Clock3],
    ['Em atraso', overdueAmount, 'text-[--danger-text]'],
    ['Falta confirmar', unknownAmount, 'text-[--warning-text]'],
    // Zero em "A pagar" ao lado de contas sem confirmação parecia dizer que nada é devido.
  ].filter(([label, value]) => value > 0 || label === 'Total' || label === 'Pago')

  return (
    <SummarySection
      id="contas"
      icon={ReceiptText}
      title="Contas do mês"
      summary={headline}
      tone={tone}
      notice={unknownCount > 0 && headline !== unconfirmed ? unconfirmed : undefined}
      className="payment-control-card"
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {amounts.map(([label, value, color, Icon]) => (
          <div key={label} className="min-w-0">
            <dt className={`flex items-center gap-1 text-xs ${color}`}>
              {Icon && <Icon size={11} aria-hidden="true" />} {label}
            </dt>
            <dd className={`text-sm font-black tabular-nums [overflow-wrap:anywhere] ${color}`}>
              {formatCurrency(value)}
            </dd>
          </div>
        ))}
      </dl>

      <div
        className="mt-4"
        role="progressbar"
        aria-label="Progresso dos pagamentos do mês"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(summary.progress ?? 0)}
      >
        <ProgressBar value={paidAmount} max={committedAmount} animated />
      </div>
      <p className="mt-1.5 text-xs text-[--text-tertiary]">
        {summary.totalCount > 0
          ? `${summary.paidCount} de ${summary.totalCount} contas pagas`
          : 'Nenhuma conta cadastrada neste mês'}
        {comparison && `. ${comparison}`}
      </p>

      {dueNext7DaysAmount > 0 && (
        <p className="mt-3 text-xs text-[--text-secondary]">
          Vence nos próximos 7 dias:{' '}
          <strong className="tabular-nums">{formatCurrency(dueNext7DaysAmount)}</strong>
        </p>
      )}

      <Link
        to={month ? `/transactions?month=${month}` : '/transactions'}
        className="mt-2 inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
      >
        Ver lançamentos e pagar
      </Link>
    </SummarySection>
  )
}
