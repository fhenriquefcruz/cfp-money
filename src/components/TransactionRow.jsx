import React, { useId, useState } from 'react'
import clsx from 'clsx'
import { format } from 'date-fns'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  Edit2,
  FilePlus2,
  Paperclip,
  Trash2,
} from 'lucide-react'
import CategoryIcon from './CategoryIcon'
import { useAccounts } from '../contexts/AccountsContext'
import { accountSettlementState, canLinkAccount } from '../domain/accountTransactions'
import { categoryAccentStyle } from '../domain/categoryComposition'
import { resolveCreditTransactionInvoiceMonth } from '../domain/creditCardCenter'
import {
  PAYMENT_STATUS,
  canToggleTransactionPayment,
  isPayableExpense,
  isStructuredCreditTransaction,
} from '../domain/paymentControl'
import {
  formatTransactionIsoDate,
  getTransactionDateContext,
  getTransactionLedgerDate,
} from '../domain/transactionDates'
import { getKind, TRANSACTION_KIND } from '../domain/transactionKind'
import { isTransactionSeries } from '../domain/transactionSeries'
import { formatCurrency, getPaymentLabel } from '../utils'

function manualPaymentPresentation(status) {
  if (status === PAYMENT_STATUS.PAID) {
    return {
      label: 'Pago',
      className: 'border-[--success-border] bg-[--success-bg] text-[--success-text]',
    }
  }

  if (status === PAYMENT_STATUS.OVERDUE) {
    return {
      label: 'Atrasado',
      className: 'border-[--danger-border] bg-[--danger-bg] text-[--danger-text]',
    }
  }

  if (status === PAYMENT_STATUS.UNKNOWN) {
    return {
      label: 'Para confirmar',
      className: 'border-[--warning-border] bg-[--warning-bg] text-[--warning-text]',
    }
  }

  return {
    label: 'Pendente',
    className: 'border-[--warning-border] bg-[--warning-bg] text-[--warning-text]',
  }
}

function invoicePaymentPresentation(paymentState = {}) {
  if (paymentState.status === PAYMENT_STATUS.PAID) {
    return {
      label: 'Fatura paga',
      tone: 'text-[--success-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.OVERDUE && paymentState.detail === 'overdue_partial') {
    return {
      label: 'Fatura parcial atrasada',
      tone: 'text-[--danger-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.OVERDUE) {
    return {
      label: 'Fatura atrasada',
      tone: 'text-[--danger-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.PARTIAL) {
    return {
      label: 'Fatura parcial',
      tone: 'text-[--warning-text]',
    }
  }

  return {
    label: 'Fatura pendente',
    tone: 'text-[--warning-text]',
  }
}

function toDateTimeLabel(value) {
  if (!value) return null
  const date = value?.toDate?.() || new Date(value)
  return Number.isNaN(date.getTime()) ? null : format(date, "dd/MM/yyyy 'às' HH:mm")
}

// Fechada, a linha mostra o que foi, a situação e o valor. Tocar nela abre os detalhes e as ações.
export default function TransactionRow({
  tx,
  cat,
  card,
  onEdit,
  onDelete,
  onOpenAttachments,
  onTogglePayment,
  paymentUpdating,
  paymentState,
  paymentSelected,
  selecting,
  onPaymentSelect,
  categoryReview,
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const accounts = useAccounts()?.accounts || []
  const linkedAccount = accounts.find((a) => a.id === tx.accountId)
  const settlementState = accountSettlementState(tx)
  const kind = getKind(tx)
  // Compras históricas permanecem identificáveis mesmo se a categoria foi removida.
  const resolvedCategory =
    cat ||
    (tx.categoryName
      ? { id: tx.categoryId, name: tx.categoryName, color: tx.categoryColor, icon: tx.categoryIcon }
      : null)
  const categoryVisual =
    kind === 'expense' && resolvedCategory ? categoryAccentStyle(resolvedCategory) : undefined
  const isIncome = kind === 'income'
  const isSavings = kind === 'savings'
  const isTransfer = kind === 'transfer'
  const dateContext = getTransactionDateContext(tx)
  const protectedGroup = isTransactionSeries(tx)
  const payableExpense = isPayableExpense(tx)
  const structuredCredit = isStructuredCreditTransaction(tx)
  const toggleablePayment = canToggleTransactionPayment(tx)
  const paid = canLinkAccount(tx)
    ? settlementState === 'confirmed'
    : paymentState.status === PAYMENT_STATUS.PAID
  const cancelled = paymentState.status === PAYMENT_STATUS.CANCELLED
  const manualPresentation = manualPaymentPresentation(
    canLinkAccount(tx) && settlementState === 'unknown'
      ? PAYMENT_STATUS.UNKNOWN
      : paymentState.status,
  )
  const invoicePresentation = invoicePaymentPresentation(paymentState)
  const invoiceMonth = structuredCredit ? resolveCreditTransactionInvoiceMonth(tx, card) : ''
  const paidAtLabel = toDateTimeLabel(tx.paidAt)
  const [baseKindLabel, KindIcon] = TRANSACTION_KIND[kind]
  const kindLabel =
    isSavings && tx.savingsMovement === 'withdrawal' ? 'Retirada da reserva' : baseKindLabel

  const selectable = payableExpense && toggleablePayment
  const attachments = tx.attachments?.length || 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="transaction-row"
      data-open={open}
      data-selecting={Boolean(selecting && selectable)}
      data-has-category={Boolean(categoryVisual)}
      style={categoryVisual}
    >
      <div className="transaction-kind-icon" data-kind={kind} aria-hidden="true">
        {categoryVisual && resolvedCategory ? (
          <CategoryIcon category={resolvedCategory} size={22} />
        ) : (
          <KindIcon size={17} />
        )}
      </div>

      <div className="transaction-row-main">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={panelId}
            className="transaction-row-toggle"
          >
            <span className="transaction-row-title">
              {tx.description || cat?.name || kindLabel}
              {tx.isInstallment && (
                <span className="ml-1.5 whitespace-nowrap text-[--text-tertiary]">
                  {tx.installmentNum}/{tx.installmentOf}
                </span>
              )}
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={clsx(
                'shrink-0 text-[--text-tertiary] transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>
          {tx.attachments?.length > 0 && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[--border-default] bg-[--bg-subtle] px-1.5 py-0.5 text-xs font-bold tabular-nums text-[--text-brand]"
              title={`${tx.attachments.length} comprovante(s) anexado(s)`}
              aria-label={`${tx.attachments.length} comprovante(s) anexado(s)`}
            >
              <Paperclip size={12} aria-hidden="true" />
              {tx.attachments.length}
            </span>
          )}
        </div>

        <div className="transaction-row-meta">
          {resolvedCategory && !isSavings && !isTransfer && (
            <span className="transaction-category-badge">{resolvedCategory.name}</span>
          )}

          {categoryReview && (
            <button type="button" onClick={() => onEdit(tx)} className="transaction-review-action">
              Revisar categoria
            </button>
          )}

          {payableExpense && toggleablePayment && (
            <button
              type="button"
              onClick={() => onTogglePayment(tx)}
              disabled={paymentUpdating}
              aria-pressed={paid}
              aria-label={`${manualPresentation.label}. ${paid ? 'Marcar como pendente' : 'Marcar como paga'}: ${tx.description || cat?.name || 'despesa'}`}
              className={`transaction-payment-status ${manualPresentation.className}`}
            >
              {paid ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
              {paymentUpdating ? 'Salvando…' : manualPresentation.label}
            </button>
          )}

          {payableExpense && structuredCredit && !toggleablePayment && (
            <span className={`text-xs font-semibold ${invoicePresentation.tone}`}>
              {invoicePresentation.label}
            </span>
          )}

          {payableExpense && cancelled && !structuredCredit && (
            <span className="transaction-cancelled-status">Cancelada</span>
          )}
        </div>
      </div>

      <span className="transaction-amount" data-kind={kind}>
        {isSavings
          ? tx.savingsMovement === 'withdrawal'
            ? '−'
            : '+'
          : isIncome
            ? '+'
            : kind === 'expense'
              ? '−'
              : ''}
        {formatCurrency(tx.amount)}
      </span>

      {selectable && (
        <label className="transaction-select-control">
          <input
            type="checkbox"
            checked={Boolean(paymentSelected)}
            onChange={() => onPaymentSelect(tx)}
            className="h-5 w-5 rounded accent-[--brand-600]"
            aria-label={`Selecionar ${tx.description || cat?.name || 'transação'}`}
          />
        </label>
      )}

      <div className="transaction-row-actions">
        <button
          type="button"
          onClick={() => onOpenAttachments(tx)}
          className="transaction-row-action"
          aria-label={
            attachments
              ? `Ver ${attachments} ${attachments === 1 ? 'comprovante' : 'comprovantes'} de ${tx.description || 'transação'}`
              : `Anexar comprovante a ${tx.description || 'transação'}`
          }
          title={attachments ? 'Ver comprovantes anexados' : 'Anexar comprovante'}
        >
          {attachments ? <Paperclip size={15} /> : <FilePlus2 size={15} />}
          <span className="sm:hidden">{attachments ? 'Comprovantes' : 'Anexar'}</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(tx)}
          className="transaction-row-action transaction-row-action--edit"
          aria-label={`Editar transação ${tx.description || cat?.name || ''}`.trim()}
        >
          <Edit2 size={15} />
          <span className="sm:hidden">Editar</span>
        </button>
        <button
          type="button"
          onClick={() => onDelete(tx)}
          className="transaction-row-action transaction-row-action--delete"
          aria-label={`Excluir transação ${tx.description || cat?.name || ''}`.trim()}
        >
          <Trash2 size={15} />
          <span className="sm:hidden">Excluir</span>
        </button>
      </div>

      <div id={panelId} hidden={!open} className="transaction-row-panel">
        {open && (
          <>
            {(isSavings || isTransfer) && <span>Tipo: {kindLabel}</span>}
            {tx.accountId && (
              <span>
                Conta:{' '}
                {linkedAccount
                  ? `${linkedAccount.name}${linkedAccount.archived ? ' (arquivada)' : ''}`
                  : 'Conta indisponível'}
              </span>
            )}
            {!payableExpense && canLinkAccount(tx) && (
              <span>
                Situação:{' '}
                {
                  {
                    unknown: 'Não confirmado',
                    confirmed: 'Confirmado',
                    pending: 'Pendente',
                    partial: 'Parcial',
                    cancelled: 'Cancelado',
                  }[settlementState]
                }
              </span>
            )}
            {!payableExpense && canLinkAccount(tx) && settlementState !== 'partial' && (
              <button type="button" disabled={paymentUpdating} onClick={() => onTogglePayment(tx)}>
                {settlementState === 'confirmed'
                  ? 'Desfazer confirmação'
                  : isSavings
                    ? tx.savingsMovement === 'withdrawal'
                      ? 'Confirmar retirada'
                      : 'Confirmar aporte'
                    : 'Confirmar recebimento'}
              </button>
            )}
            {tx.paymentMethod && !isSavings && !isTransfer && (
              <span>Meio de pagamento: {getPaymentLabel(tx.paymentMethod)}</span>
            )}
            {(tx.cardId || tx.paymentMethod === 'credit_card') && (card?.name || tx.cardName) && (
              <span>Cartão: {card?.name || tx.cardName}</span>
            )}
            {dateContext.activityDate !== getTransactionLedgerDate(tx) && (
              <span>
                {dateContext.structuredCredit || payableExpense ? 'Compra' : 'Movimentação'}:{' '}
                {formatTransactionIsoDate(dateContext.activityDate)}
              </span>
            )}
            {!structuredCredit && tx.dueDate && tx.dueDate !== dateContext.activityDate && (
              <span>
                {tx.paymentMethod === 'credit_card' ? 'Pagamento' : 'Vencimento'}:{' '}
                {dateContext.accountingLabel}
              </span>
            )}
            {structuredCredit && dateContext.hasSeparateAccountingDate && (
              <span>Fatura: {dateContext.accountingLabel}</span>
            )}
            {paidAtLabel && <span>Pago em: {paidAtLabel}</span>}
            {payableExpense && structuredCredit && (
              <Link
                to={`/transactions?view=cards&month=${encodeURIComponent(invoiceMonth)}&card=${encodeURIComponent(tx.cardId || '')}`}
                aria-label={`Abrir fatura de ${tx.cardName || card?.name || 'cartão'}`}
              >
                Abrir fatura
              </Link>
            )}
            {protectedGroup && (
              <span>{tx.isInstallment ? 'Série parcelada' : 'Série recorrente'}</span>
            )}
            {isSavings && tx.savingsInstitution && (
              <span>Instituição: {tx.savingsInstitution}</span>
            )}
            {isSavings && tx.savingsDestination && <span>Destino: {tx.savingsDestination}</span>}
            {tx.origin === 'muse' && <span>Criado pelo Muse</span>}
            {tx.notes && <span className="transaction-row-note">Observação: {tx.notes}</span>}
          </>
        )}
      </div>
    </motion.div>
  )
}
