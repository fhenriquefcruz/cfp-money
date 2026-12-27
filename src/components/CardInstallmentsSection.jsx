import React, { useState } from 'react'
import { CheckCircle2, Clock3 } from 'lucide-react'
import { useTransactions } from '../contexts/AppContext'
import { PAYMENT_STATUS, getTransactionPaymentStatus } from '../domain/paymentControl'
import { formatCurrency, formatDate } from '../utils'
import CategoryIcon from './CategoryIcon'
import { Card } from './ui'

const STATUS_CLASS = {
  [PAYMENT_STATUS.PAID]: ['Paga', 'bg-[--success-bg] text-[--success-text]'],
  [PAYMENT_STATUS.UNKNOWN]: ['Já pagou?', 'bg-[--warning-bg] text-[--warning-text]'],
  [PAYMENT_STATUS.OVERDUE]: ['Vencida', 'bg-[--danger-bg] text-[--danger-text]'],
}
const PENDING_CLASS = ['A pagar', 'bg-[--warning-bg] text-[--warning-text]']

// Parcelas da etapa 1.4: despesas com data própria, pagas uma a uma.
export default function CardInstallmentsSection({ summary, monthLabel }) {
  const { setTransactionPaymentStatus } = useTransactions()
  const [updatingId, setUpdatingId] = useState(null)

  const toggle = async (item, paid) => {
    setUpdatingId(item.id)
    try {
      await setTransactionPaymentStatus(item.id, !paid)
    } catch {
      // O contexto já avisou; a parcela permanece como estava.
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <section aria-label="Parcelas do cartão">
      <Card className="shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-black text-[--text-primary]">Parcelas de {monthLabel}</h2>
          <p className="text-xs text-[--text-secondary]">
            <strong>{formatCurrency(summary.total)}</strong> no mês ·{' '}
            {formatCurrency(summary.remaining)} a pagar
          </p>
        </div>
        {summary.futureCount > 0 && (
          <p className="mt-1 text-xs text-[--text-tertiary]">
            Depois deste mês: {formatCurrency(summary.futureTotal)} em {summary.futureCount}{' '}
            {summary.futureCount === 1 ? 'parcela' : 'parcelas'}.
          </p>
        )}

        {summary.items.length > 0 && (
          <ul className="mt-3 divide-y divide-[--border-subtle]">
            {summary.items.map((item) => {
              const status = getTransactionPaymentStatus(item)
              const paid = status === PAYMENT_STATUS.PAID
              const [label, className] = STATUS_CLASS[status] || PENDING_CLASS
              const name = item.description || item.categoryName || 'Compra no cartão'
              const position = item.isInstallment
                ? ` ${item.installmentNum}/${item.installmentOf}`
                : ''

              return (
                <li key={item.id} className="flex min-w-0 flex-wrap items-center gap-3 py-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[--bg-hover]"
                    aria-hidden="true"
                  >
                    <CategoryIcon icon={item.categoryIcon} name={item.categoryName} size={17} />
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-xs font-bold text-[--text-primary] [overflow-wrap:anywhere]">
                      {name}
                      {position}
                    </p>
                    <p className="mt-0.5 text-xs text-[--text-tertiary]">
                      {item.cardName || 'Cartão'} · pagamento em {formatDate(item.dueDate)}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-3">
                    <strong className="text-xs tabular-nums text-[--text-primary]">
                      {formatCurrency(item.amount)}
                    </strong>
                    <button
                      type="button"
                      disabled={updatingId !== null}
                      aria-pressed={paid}
                      aria-label={`${paid ? 'Marcar como pendente' : 'Marcar como paga'}: ${name}${position}`}
                      onClick={() => toggle(item, paid)}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${className}`}
                    >
                      {paid ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : (
                        <Clock3 size={14} aria-hidden="true" />
                      )}
                      {updatingId === item.id ? 'Salvando…' : label}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </section>
  )
}
