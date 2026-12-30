import React, { useRef, useState } from 'react'
import { clsx } from 'clsx'
import { formatCurrency, formatDate } from '../utils'
import { Button, Card } from './ui'
import CardInstallmentsSection from './CardInstallmentsSection'
import CategoryIcon from './CategoryIcon'

// Só os estados que mudam o que a pessoa faz; os demais ficam claros pelo valor e pela data.
const STATUS = {
  due_today: 'Pagar hoje',
  partially_paid: 'Paga em parte',
  overdue: 'Em atraso',
  overdue_partial: 'Em atraso, paga em parte',
  overpaid: 'Com crédito',
}

const cardLabel = ({ name, last4 }) => `${name}${last4 ? ` •• ${last4}` : ''}`

function Fact({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[--text-tertiary]">{label}</dt>
      <dd className="text-right font-bold tabular-nums text-[--text-primary]">{children}</dd>
    </div>
  )
}

function LimitUsage({ invoice, installments }) {
  const limit = Math.max(0, Number(invoice.card.limit) || 0)
  if (!limit) return null

  const committed =
    invoice.lifecycle.remainingAmount +
    invoice.futureCommitmentTotal +
    installments.remaining +
    installments.futureRemaining
  const usage = Math.round((committed / limit) * 100)
  const exceeded = committed > limit

  return (
    <div className="text-xs">
      <div className="flex justify-between gap-2">
        <span className="text-[--text-tertiary]">Limite em uso a partir deste mês</span>
        <strong
          className={clsx('shrink-0', exceeded ? 'text-[--danger-text]' : 'text-[--text-primary]')}
        >
          {usage === 0 && committed > 0 ? 'menos de 1%' : `${usage}%`}
        </strong>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[--bg-hover]">
        <div
          className={`h-full rounded-full ${exceeded ? 'bg-[--danger-icon]' : 'bg-[--brand-500]'}`}
          style={{ width: `${Math.min(100, usage)}%` }}
        />
      </div>
      <p className="mt-1.5 text-[--text-tertiary]">
        {formatCurrency(committed)} de {formatCurrency(limit)},{' '}
        {exceeded
          ? `passou ${formatCurrency(committed - limit)}`
          : `sobram ${formatCurrency(limit - committed)}`}
      </p>
    </div>
  )
}

function paymentSummary({ remaining, total, late, dueDate }, today) {
  if (remaining <= 0) return total > 0 ? 'Tudo pago neste mês' : 'Nada para pagar'
  if (late > 0) return `${formatCurrency(late)} em atraso`
  if (!dueDate) return `Falta pagar ${formatCurrency(remaining)}`
  return dueDate < today
    ? `Confira se já pagou em ${formatDate(dueDate)}`
    : `Próximo pagamento em ${formatDate(dueDate)}`
}

// O que há no cartão que está na frente da carteira.
export default function CreditCardDetails({
  block,
  today,
  canBeMain,
  saved,
  onMain,
  onEdit,
  onManage,
}) {
  const { invoice, installments, late } = block
  const name = invoice ? cardLabel(invoice.card) : 'Outros cartões'
  const hasInvoice = Boolean(invoice && (invoice.itemCount > 0 || invoice.events.length > 0))
  const status = hasInvoice ? STATUS[invoice.status] : ''
  const [mainError, setMainError] = useState(false)
  const editRef = useRef(null)
  // O botão some quando dá certo; o foco passa para o vizinho.
  const makeMain = async () => {
    setMainError(false)
    try {
      await onMain()
      editRef.current?.focus()
    } catch {
      setMainError(true)
    }
  }
  const canPay = Boolean(invoice && invoice.lifecycle.remainingAmount > 0)

  return (
    <Card className="h-full min-w-0">
      <section aria-label={`Detalhes de ${name}`} className="space-y-4">
        <div>
          <h2 className="text-xs font-semibold text-[--text-tertiary] [overflow-wrap:anywhere]">
            {status ? `${name} · ${status}` : name}
          </h2>
          <p
            aria-live="polite"
            className={clsx(
              'mt-0.5 text-base font-black [overflow-wrap:anywhere]',
              late > 0 ? 'text-[--danger-text]' : 'text-[--text-primary]',
            )}
          >
            {paymentSummary(block, today)}
          </p>
        </div>

        {canPay && (
          <Button variant="primary" size="sm" onClick={() => onManage(invoice.card.id)}>
            Registrar pagamento<span className="sr-only"> de {name}</span>
          </Button>
        )}

        {canPay && installments.remaining > 0 && (
          <p className="text-xs text-[--text-secondary]">
            Fatura de {formatCurrency(invoice.lifecycle.remainingAmount)} e compras do mês de{' '}
            {formatCurrency(installments.remaining)}
          </p>
        )}

        {(installments.items.length > 0 || installments.futureCount > 0) && (
          <CardInstallmentsSection summary={installments} cardName={name} isOther={!invoice} />
        )}

        {hasInvoice && (
          <section aria-label={`Compras da fatura ${name}`}>
            <h3 className="text-xs font-black text-[--text-primary]">
              {invoice.itemCount} {invoice.itemCount === 1 ? 'lançamento' : 'lançamentos'} nesta
              fatura
            </h3>
            {invoice.items.map((transaction, index) => (
              <TransactionRow key={transaction.id || index} transaction={transaction} />
            ))}
          </section>
        )}

        {invoice && (hasInvoice || invoice.allTime > 0) && (
          <dl className="space-y-1.5 border-t border-[--border-subtle] pt-3 text-xs">
            {hasInvoice && (
              <>
                <Fact label="Total da fatura">{formatCurrency(invoice.total)}</Fact>
                <Fact label="Já pago">{formatCurrency(invoice.lifecycle.paidAmount)}</Fact>
              </>
            )}
            {invoice.futureCommitmentTotal > 0 && (
              <Fact label="Depois deste mês">{formatCurrency(invoice.futureCommitmentTotal)}</Fact>
            )}
            {invoice.allTime > 0 && (
              <Fact label="Histórico do cartão">{formatCurrency(invoice.allTime)}</Fact>
            )}
          </dl>
        )}

        {invoice && <LimitUsage invoice={invoice} installments={installments} />}

        {invoice?.card.historicalOnly && (
          <p className="text-xs text-[--warning-text]">Cartão removido; histórico preservado.</p>
        )}

        {invoice && !canPay && hasInvoice && (
          <Button variant="secondary" size="sm" onClick={() => onManage(invoice.card.id)}>
            Ver pagamentos<span className="sr-only"> de {name}</span>
          </Button>
        )}

        {saved && (
          <div className="flex flex-wrap items-center gap-2">
            {canBeMain && (
              <Button variant="secondary" size="sm" onClick={makeMain}>
                Usar como principal
              </Button>
            )}
            <Button ref={editRef} variant="secondary" size="sm" onClick={onEdit}>
              Editar cartão
            </Button>
          </div>
        )}
        {mainError && (
          <p role="alert" className="text-xs font-semibold text-[--danger-text]">
            Não foi possível mudar o cartão principal. Tente de novo.
          </p>
        )}
      </section>
    </Card>
  )
}

function TransactionRow({ transaction }) {
  const purchaseDate =
    transaction.purchaseDate || transaction.originalPurchaseDate || transaction.date

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-[--border-subtle] py-3 last:border-b-0 last:pb-0">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[--bg-hover] text-[--text-secondary]">
        <CategoryIcon icon={transaction.categoryIcon} name={transaction.categoryName} size={17} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-xs font-bold text-[--text-primary]">
            {transaction.description || 'Compra no cartão'}
          </p>
          {transaction.isInstallment && (
            <span className="rounded-full bg-[--brand-100] px-2 py-0.5 text-xs font-black text-[--brand-700]">
              {transaction.installmentNum}/{transaction.installmentOf}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-[--text-tertiary]">
          {transaction.categoryName || 'Sem categoria'}, compra em {formatDate(purchaseDate)}
        </p>
      </div>

      <p className="max-w-[45%] shrink-0 text-right text-xs font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
        {formatCurrency(transaction.amount)}
      </p>
    </div>
  )
}
