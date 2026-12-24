// src/components/TransactionList.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  Edit2,
  Trash2,
  X,
  FileText,
  ArrowLeftRight,
  PiggyBank,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  TrendingUp,
  TrendingDown,
  ArrowUpDown,
  CheckCircle2,
  Clock3,
  Paperclip,
  FilePlus2,
} from 'lucide-react'
import {
  useCategories,
  useCreditCards,
  useInvoiceEvents,
  useNotifications,
  useTransactions,
} from '../contexts/AppContext'
import { useAuth } from '../contexts/AuthContext'
import { Button, EmptyState, Input, Modal } from './ui'
import TransactionForm from './TransactionForm'
import TransactionAttachmentManager from './TransactionAttachmentManager'
import TransactionSeriesModal from './TransactionSeriesModal'
import TransactionCsvImportModal from './TransactionCsvImportModal'
import TransactionSavedViews from './TransactionSavedViews'
import CategoryCompositionVisual from './CategoryCompositionVisual'
import CategoryReviewNotice from './CategoryReviewNotice'
import CategoryIcon from './CategoryIcon'
import {
  categoryAccentStyle,
  categoryCompositionFromTransactions,
} from '../domain/categoryComposition'
import {
  formatCurrency,
  getPaymentLabel,
  exportToCSV,
  exportToPDF,
  PAYMENT_METHODS,
} from '../utils'
import { addMonths, endOfMonth, format, startOfMonth, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { defaultDateRangeEnd, summarizeTransactions } from '../domain/finance'
import {
  formatTransactionIsoDate,
  getTransactionLedgerDate,
  getTransactionDateContext,
} from '../domain/transactionDates'
import { buildCategoryReviewQueue, summarizeCategoryReviews } from '../domain/categoryReview'
import { resolveCreditTransactionInvoiceMonth } from '../domain/creditCardCenter'
import { isTransactionSeries } from '../domain/transactionSeries'
import {
  PAYMENT_BATCH_LIMIT,
  PAYMENT_STATUS,
  buildPaymentBulkOperation,
  buildPaymentStatusIndex,
  buildPaymentUndoOperation,
  canToggleTransactionPayment,
  getTransactionPaymentState,
  isPayableExpense,
  isStructuredCreditTransaction,
  isTransactionPaid,
} from '../domain/paymentControl'
import {
  createSavedTransactionView,
  readSavedTransactionViews,
  removeSavedTransactionView,
  writeSavedTransactionViews,
} from '../domain/transactionViews'

import { useAccounts } from '../contexts/AccountsContext'
import { canLinkAccount, accountSettlementState } from '../domain/accountTransactions'

const CreditCardsDashboard = React.lazy(() => import('./CreditCardsDashboard'))

const RANGE_FILTERS = [
  {
    id: 'last_3_months',
    label: 'Últimos 3 meses',
    getRange: () => ({
      from: format(startOfMonth(subMonths(new Date(), 2)), 'yyyy-MM-dd'),
      to: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    }),
  },
  {
    id: 'current_year',
    label: 'Este ano',
    getRange: () => ({
      from: `${new Date().getFullYear()}-01-01`,
      to: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    }),
  },
  { id: 'all', label: 'Todos', getRange: () => ({ from: '', to: '' }) },
]

function monthRange(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return getCurrentMonthRange()
  const [year, month] = monthKey.split('-').map(Number)
  const date = new Date(year, month - 1, 1)
  return {
    from: format(startOfMonth(date), 'yyyy-MM-dd'),
    to: format(endOfMonth(date), 'yyyy-MM-dd'),
  }
}

function fullMonthKey(range = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(range.from || '') || !range.to) return ''
  const monthKey = range.from.slice(0, 7)
  const expected = monthRange(monthKey)
  return range.from === expected.from && range.to === expected.to ? monthKey : ''
}

function shiftMonthKey(monthKey, amount) {
  const [year, month] = monthKey.split('-').map(Number)
  return format(addMonths(new Date(year, month - 1, 1), amount), 'yyyy-MM')
}

function monthTitle(monthKey) {
  const [year, month] = monthKey.split('-').map(Number)
  const label = format(new Date(year, month - 1, 1), "MMMM 'de' yyyy", { locale: ptBR })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function getCurrentMonthRange() {
  return {
    from: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    to: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
  }
}

function TransactionViewSwitcher({ invoiceView, onChange }) {
  return (
    <div
      aria-label="Visualização de transações"
      className="flex gap-2 rounded-2xl border border-[--border-default] bg-[--bg-subtle] p-1"
    >
      {[
        ['transactions', 'Lançamentos'],
        ['cards', 'Faturas'],
      ].map(([view, label]) => (
        <button
          key={view}
          type="button"
          onClick={() => onChange(view)}
          aria-pressed={invoiceView === (view === 'cards')}
          className="min-h-10 flex-1 rounded-xl px-3 text-sm font-bold text-[--text-secondary] transition-colors hover:bg-[--bg-hover] aria-pressed:bg-[--bg-surface] aria-pressed:text-[--text-primary] aria-pressed:shadow-sm"
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function TransactionPageIntro({ invoiceView, count, onNew }) {
  return (
    <header className="transaction-page-intro">
      <div className="transaction-page-intro__main">
        <p className="transaction-page-intro__eyebrow">Seu dinheiro no tempo certo</p>
        <h1>Transações</h1>
        <p className="transaction-page-intro__description">
          {invoiceView
            ? 'Veja quanto cada cartão reúne neste mês e acompanhe o que falta pagar.'
            : `${count} ${count === 1 ? 'lançamento encontrado' : 'lançamentos encontrados'}. Acompanhe entradas, saídas e parcelas no mês em que vencem.`}
        </p>
        <div className="transaction-page-intro__path" aria-label="Etapas da compra no cartão">
          <span>Compra</span>
          <span aria-hidden="true">→</span>
          <span>Parcela mensal</span>
          <span aria-hidden="true">→</span>
          <span>Fatura</span>
        </div>
      </div>
      <div className="transaction-page-intro__aside">
        <p className="transaction-page-intro__aside-label">Como ler esta visão</p>
        <strong>{invoiceView ? 'O que pagar por cartão' : 'O mês de cada gasto'}</strong>
        <p>
          {invoiceView
            ? 'A fatura soma só as parcelas do período. Pagamentos reduzem o pendente; parcelas futuras aparecem à parte.'
            : 'Compras no cartão entram pelo vencimento de cada parcela. Os outros lançamentos seguem sua data registrada.'}
        </p>
      </div>
      <div className="transaction-page-intro__action">
        <button type="button" onClick={onNew} className="transaction-page-intro__create">
          <Plus size={17} />
          Nova transação
        </button>
      </div>
    </header>
  )
}

function TransactionMobileAction({ onNew }) {
  return (
    <button
      type="button"
      onClick={onNew}
      className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[--brand-600] text-[--on-primary] shadow-lg transition-all hover:bg-[--brand-700] active:scale-95 lg:hidden"
      aria-label="Adicionar nova transação"
    >
      <Plus size={24} />
    </button>
  )
}

// Agrupa transações por data
function groupByDate(txs) {
  const groups = {}
  txs.forEach((tx) => {
    const ledgerDate = getTransactionLedgerDate(tx) || tx.date || ''
    if (!groups[ledgerDate]) groups[ledgerDate] = []
    groups[ledgerDate].push(tx)
  })
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
}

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
      label: 'A revisar',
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
      className: 'border-[--success-border] bg-[--success-bg] text-[--success-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.OVERDUE && paymentState.detail === 'overdue_partial') {
    return {
      label: 'Fatura parcial atrasada',
      className: 'border-[--danger-border] bg-[--danger-bg] text-[--danger-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.OVERDUE) {
    return {
      label: 'Fatura atrasada',
      className: 'border-[--danger-border] bg-[--danger-bg] text-[--danger-text]',
    }
  }

  if (paymentState.status === PAYMENT_STATUS.PARTIAL) {
    return {
      label: 'Fatura parcial',
      className: 'border-[--warning-border] bg-[--warning-bg] text-[--warning-text]',
    }
  }

  return {
    label: 'Fatura pendente',
    className: 'border-[--warning-border] bg-[--warning-bg] text-[--warning-text]',
  }
}

function toDateTimeLabel(value) {
  if (!value) return null
  const date = value?.toDate?.() || new Date(value)
  return Number.isNaN(date.getTime()) ? null : format(date, "dd/MM/yyyy 'às' HH:mm")
}

const TRANSACTION_KIND = {
  income: ['Receita', TrendingUp],
  expense: ['Despesa', TrendingDown],
  transfer: ['Transferência', ArrowLeftRight],
  savings: ['Aporte / reserva', PiggyBank],
}

const getKind = (transaction) =>
  transaction.isSavings
    ? 'savings'
    : transaction.flowType === 'transfer' || transaction.kind === 'transfer'
      ? 'transfer'
      : transaction.type === 'income'
        ? 'income'
        : 'expense'

function TxRow({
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
  onPaymentSelect,
  categoryReview,
}) {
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
  const createdAtLabel = toDateTimeLabel(tx.createdAt)
  const paidAtLabel = toDateTimeLabel(tx.paidAt)
  const [baseKindLabel, KindIcon] = TRANSACTION_KIND[kind]
  const kindLabel =
    isSavings && tx.savingsMovement === 'withdrawal' ? 'Retirada da reserva' : baseKindLabel

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="transaction-row transaction-row-refined group"
      data-has-category={Boolean(categoryVisual)}
      style={categoryVisual}
    >
      <div className="transaction-kind-icon" data-kind={kind} aria-hidden="true">
        {categoryVisual && resolvedCategory ? (
          <CategoryIcon category={resolvedCategory} size={18} />
        ) : (
          <KindIcon size={17} />
        )}
      </div>

      <div className="transaction-row-main">
        <div className="transaction-row-heading">
          <p className="transaction-row-title">
            {tx.description || cat?.name || kindLabel}
            {tx.isInstallment && (
              <span className="ml-1.5 whitespace-nowrap text-[--text-tertiary]">
                {tx.installmentNum}/{tx.installmentOf}
              </span>
            )}
          </p>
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
            <span className="transaction-category-badge">
              <CategoryIcon category={resolvedCategory} size={14} />
              {resolvedCategory.name}
            </span>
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
              aria-label={`${paid ? 'Marcar como pendente' : 'Marcar como paga'}: ${tx.description || cat?.name || 'despesa'}`}
              className={`transaction-payment-status ${manualPresentation.className}`}
            >
              {paid ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
              {paymentUpdating ? 'Salvando…' : manualPresentation.label}
            </button>
          )}

          {payableExpense && structuredCredit && !toggleablePayment && (
            <Link
              to={`/transactions?view=cards&month=${encodeURIComponent(invoiceMonth)}&card=${encodeURIComponent(tx.cardId || '')}`}
              aria-label={`Abrir fatura de ${tx.cardName || card?.name || 'cartão'}`}
              className={`transaction-payment-status ${invoicePresentation.className}`}
            >
              {paid ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
              {invoicePresentation.label}
            </Link>
          )}

          {payableExpense && cancelled && !structuredCredit && (
            <span className="transaction-cancelled-status">Cancelada</span>
          )}
        </div>

        <details className="transaction-row-details">
          <summary className="transaction-row-details-summary">
            <ChevronDown size={12} />
            Detalhes
          </summary>
          <div className="transaction-row-details-panel">
            <span>Tipo: {kindLabel}</span>
            <span>
              Conta:{' '}
              {tx.accountId
                ? linkedAccount
                  ? `${linkedAccount.name}${linkedAccount.archived ? ' (arquivada)' : ''}`
                  : 'Conta indisponível'
                : 'Sem conta vinculada'}
            </span>
            {canLinkAccount(tx) && (
              <span>
                Realização:{' '}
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
            {tx.cardId && (card?.name || tx.cardName) && (
              <span>Cartão: {card?.name || tx.cardName}</span>
            )}
            <span>
              {dateContext.structuredCredit ? 'Compra' : 'Movimentação'}:{' '}
              {formatTransactionIsoDate(dateContext.activityDate)}
            </span>
            {!structuredCredit && tx.dueDate && tx.dueDate !== dateContext.activityDate && (
              <span>Vencimento: {dateContext.accountingLabel}</span>
            )}
            {structuredCredit && dateContext.hasSeparateAccountingDate && (
              <span>Fatura: {dateContext.accountingLabel}</span>
            )}
            {paidAtLabel && <span>Pago em: {paidAtLabel}</span>}
            {createdAtLabel && <span>Cadastro: {createdAtLabel}</span>}
            {protectedGroup && (
              <span>{tx.isInstallment ? 'Série parcelada' : 'Série recorrente'}</span>
            )}
            {isSavings && tx.savingsInstitution && (
              <span>Instituição: {tx.savingsInstitution}</span>
            )}
            {isSavings && tx.savingsDestination && <span>Destino: {tx.savingsDestination}</span>}
            {tx.notes && <span className="transaction-row-note">Observação: {tx.notes}</span>}
          </div>
        </details>
      </div>

      <div className="transaction-row__aside transaction-row-aside-refined">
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

        <div className="transaction-row-controls">
          {payableExpense && toggleablePayment && (
            <label className="transaction-select-control">
              <input
                type="checkbox"
                checked={Boolean(paymentSelected)}
                onChange={() => onPaymentSelect(tx)}
                className="h-4 w-4 rounded accent-[--brand-600]"
                aria-label={`Selecionar ${tx.description || cat?.name || 'transação'}`}
              />
              <span className="hidden xl:inline">Selecionar</span>
            </label>
          )}

          <div className="transaction-row-actions">
            <button
              type="button"
              onClick={() => onOpenAttachments(tx)}
              className="transaction-row-action flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-lg border border-[--border-default] px-2 text-[--text-secondary] hover:bg-[--bg-hover]"
              aria-label={
                tx.attachments?.length
                  ? `Ver ${tx.attachments.length} ${tx.attachments.length === 1 ? 'comprovante' : 'comprovantes'} de ${tx.description || 'transação'}`
                  : `Anexar comprovante a ${tx.description || 'transação'}`
              }
              title={tx.attachments?.length ? 'Ver comprovantes anexados' : 'Anexar comprovante'}
            >
              {tx.attachments?.length ? (
                <>
                  <Paperclip size={15} className="text-[--text-brand]" aria-hidden="true" />
                  <span className="text-xs font-bold tabular-nums">{tx.attachments.length}</span>
                </>
              ) : (
                <FilePlus2 size={15} aria-hidden="true" />
              )}
            </button>
            <button
              onClick={() => onEdit(tx)}
              className="transaction-row-action transaction-row-action--edit"
              aria-label={`Editar transação ${tx.description || cat?.name || ''}`.trim()}
            >
              <Edit2 size={13} />
            </button>
            <button
              onClick={() => onDelete(tx)}
              className="transaction-row-action transaction-row-action--delete"
              aria-label={`Excluir transação ${tx.description || cat?.name || ''}`.trim()}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function getMonthRouteRange(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return null
  const [year, month] = monthKey.split('-').map(Number)
  if (month < 1 || month > 12) return null
  const lastDay = new Date(year, month, 0).getDate()
  return {
    from: `${monthKey}-01`,
    to: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  }
}

export default function TransactionList() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const invoiceView = searchParams.get('view') === 'cards'
  const {
    transactions,
    removeTransaction,
    removeTransactionBatch,
    importTransactionBatch,
    applyTransactionSeriesOperation,
    setTransactionPaymentStatus,
    commitPaymentStatusOperation,
  } = useTransactions()
  const { showNotification } = useNotifications()
  const { categories } = useCategories()
  const { creditCards } = useCreditCards()
  const { invoiceEvents } = useInvoiceEvents()

  const [search, setSearch] = useState(() => searchParams.get('search') || '')
  const [attachmentTransaction, setAttachmentTransaction] = useState(null)
  const [attachmentKind, setAttachmentKind] = useState('transaction')
  const openAttachmentManager = (transaction, kind = 'transaction') => {
    setAttachmentKind(kind)
    setAttachmentTransaction(transaction)
  }
  const [typeFilter, setTypeFilter] = useState('all')
  const [catFilter, setCatFilter] = useState(() => searchParams.get('category') || 'all')
  const [payFilter, setPayFilter] = useState('all')
  const [accountFilter, setAccountFilter] = useState('all')
  const accounts = useAccounts()?.accounts || []
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')
  const [categoryReviewOnly, setCategoryReviewOnly] = useState(
    () => searchParams.get('review') === 'categories',
  )
  const [dateRange, setDateRange] = useState(
    () =>
      getMonthRouteRange(searchParams.get('month')) ||
      (searchParams.get('scope') === 'all' ? { from: '', to: '' } : getCurrentMonthRange()),
  )
  const [showFilters, setShowFilters] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [deleteId, setDeleteId] = useState(null)
  const [seriesAction, setSeriesAction] = useState(null)
  const [importModal, setImportModal] = useState(false)
  const [lastImportIds, setLastImportIds] = useState([])
  const [savedViews, setSavedViews] = useState([])
  const [page, setPage] = useState(1)
  const [sortAsc, setSortAsc] = useState(false)
  const [paymentUpdatingIds, setPaymentUpdatingIds] = useState(() => new Set())
  const [selectedPaymentIds, setSelectedPaymentIds] = useState(() => new Set())
  const [lastPaymentOperation, setLastPaymentOperation] = useState(null)
  const [bulkPaymentUpdating, setBulkPaymentUpdating] = useState(false)
  // Guarda a ação não confirmada: tentar de novo reusa as mesmas chaves.
  const pendingPaymentRef = useRef({})
  const PER_PAGE = 30

  const paymentStatusIndex = useMemo(
    () => buildPaymentStatusIndex({ transactions, creditCards, invoiceEvents }),
    [transactions, creditCards, invoiceEvents],
  )
  const categoryReviewQueue = useMemo(
    () => buildCategoryReviewQueue(transactions, categories),
    [transactions, categories],
  )
  const categoryReviewSummary = useMemo(
    () => summarizeCategoryReviews(categoryReviewQueue),
    [categoryReviewQueue],
  )
  const categoryReviewIndex = useMemo(
    () => new Map(categoryReviewQueue.map((item) => [item.transactionId, item])),
    [categoryReviewQueue],
  )

  const filtered = useMemo(() => {
    let txs = transactions.filter((tx) => {
      if (
        accountFilter === 'none'
          ? Boolean(tx.accountId)
          : accountFilter !== 'all' && tx.accountId !== accountFilter
      )
        return false
      if (typeFilter !== 'all' && getKind(tx) !== typeFilter) return false
      if (catFilter !== 'all' && tx.categoryId !== catFilter) return false
      if (payFilter !== 'all' && tx.paymentMethod !== payFilter) return false
      if (categoryReviewOnly && !categoryReviewIndex.has(tx.id)) return false

      if (paymentStatusFilter !== 'all') {
        if (!isPayableExpense(tx)) return false

        const paymentState = getTransactionPaymentState(tx, paymentStatusIndex)
        const status = paymentState.status

        if (
          paymentStatusFilter === 'to_pay' &&
          ![PAYMENT_STATUS.PENDING, PAYMENT_STATUS.PARTIAL, PAYMENT_STATUS.OVERDUE].includes(status)
        ) {
          return false
        }

        if (paymentStatusFilter !== 'to_pay' && status !== paymentStatusFilter) {
          return false
        }
      }

      const ledgerDate = getTransactionLedgerDate(tx)
      if (dateRange.from && ledgerDate < dateRange.from) return false
      if (dateRange.to && ledgerDate > dateRange.to) return false
      if (search) {
        const q = search.toLowerCase()
        if (
          !tx.description?.toLowerCase().includes(q) &&
          !tx.categoryName?.toLowerCase().includes(q) &&
          !tx.notes?.toLowerCase().includes(q)
        )
          return false
      }
      return true
    })
    txs.sort((a, b) => {
      const firstDate = getTransactionLedgerDate(a)
      const secondDate = getTransactionLedgerDate(b)
      return sortAsc ? firstDate.localeCompare(secondDate) : secondDate.localeCompare(firstDate)
    })
    return txs
  }, [
    transactions,
    accountFilter,
    typeFilter,
    catFilter,
    payFilter,
    paymentStatusFilter,
    paymentStatusIndex,
    categoryReviewOnly,
    categoryReviewIndex,
    dateRange,
    search,
    sortAsc,
  ])

  const bulkPaymentCandidates = useMemo(
    () =>
      filtered.filter(
        (transaction) => isPayableExpense(transaction) && canToggleTransactionPayment(transaction),
      ),
    [filtered],
  )

  const selectedPaymentTransactions = useMemo(
    () =>
      transactions.filter(
        (transaction) =>
          selectedPaymentIds.has(transaction.id) && canToggleTransactionPayment(transaction),
      ),
    [transactions, selectedPaymentIds],
  )

  useEffect(() => {
    setSelectedPaymentIds(new Set())
  }, [
    typeFilter,
    catFilter,
    payFilter,
    paymentStatusFilter,
    categoryReviewOnly,
    dateRange.from,
    dateRange.to,
    search,
  ])

  useEffect(() => {
    setSearch(searchParams.get('search') || '')
    setCatFilter(searchParams.get('category') || 'all')

    const monthRange = getMonthRouteRange(searchParams.get('month'))
    setDateRange(
      monthRange ||
        (searchParams.get('scope') === 'all' ? { from: '', to: '' } : getCurrentMonthRange()),
    )

    setCategoryReviewOnly(searchParams.get('review') === 'categories')
    setPage(1)
  }, [searchParams])

  useEffect(() => {
    if (!user?.uid || typeof window === 'undefined') {
      setSavedViews([])
      return
    }

    setSavedViews(readSavedTransactionViews(user.uid, window.localStorage))
  }, [user?.uid])

  const summary = useMemo(() => summarizeTransactions(filtered), [filtered])
  const expenseComposition = useMemo(
    () => categoryCompositionFromTransactions(filtered, categories),
    [filtered, categories],
  )

  const grouped = useMemo(() => groupByDate(filtered.slice(0, page * PER_PAGE)), [filtered, page])
  const hasMore = filtered.length > page * PER_PAGE
  const currentMonthRange = getCurrentMonthRange()
  const currentMonthKey = currentMonthRange.from.slice(0, 7)
  const visibleMonthKey = fullMonthKey(dateRange)
  const selectedRangeFilter =
    RANGE_FILTERS.find((preset) => {
      const range = preset.getRange()
      return dateRange.from === range.from && dateRange.to === range.to
    })?.id || (visibleMonthKey ? 'month' : 'custom')
  const hasExpandedDateFilter = !visibleMonthKey
  const savableFilterCount = [
    typeFilter !== 'all',
    catFilter !== 'all',
    payFilter !== 'all',
    paymentStatusFilter !== 'all',
    visibleMonthKey !== currentMonthKey || hasExpandedDateFilter,
  ].filter(Boolean).length
  const currentDatePreset = selectedRangeFilter === 'month' ? '' : selectedRangeFilter

  const navigateMonth = (amount) => {
    const baseMonth = visibleMonthKey || currentMonthKey
    setDateRange(monthRange(shiftMonthKey(baseMonth, amount)))
    setPage(1)
  }

  const applyRangeFilter = (filterId) => {
    if (filterId === 'month') {
      setDateRange(monthRange(visibleMonthKey || currentMonthKey))
    } else if (filterId === 'custom') {
      return
    } else {
      const preset = RANGE_FILTERS.find((item) => item.id === filterId)
      if (preset) setDateRange(preset.getRange())
    }
    setPage(1)
  }

  const activeFilterChips = [
    accountFilter !== 'all' && [
      'account',
      accountFilter === 'none'
        ? 'Sem conta vinculada'
        : accounts.find((a) => a.id === accountFilter)?.name || 'Conta',
    ],
    typeFilter !== 'all' && ['type', TRANSACTION_KIND[typeFilter][0]],
    catFilter !== 'all' && [
      'category',
      categories.find((category) => category.id === catFilter)?.name || 'Categoria',
    ],
    payFilter !== 'all' && ['payment', getPaymentLabel(payFilter)],
    paymentStatusFilter !== 'all' && [
      'status',
      {
        unknown: 'A revisar',
        to_pay: 'A pagar',
        pending: 'Pendente',
        partial: 'Parcial',
        overdue: 'Atrasada',
        paid: 'Paga',
        cancelled: 'Cancelada',
      }[paymentStatusFilter] || paymentStatusFilter,
    ],
    categoryReviewOnly && ['review', 'Categorias em revisão'],
    hasExpandedDateFilter && [
      'date',
      RANGE_FILTERS.find((preset) => preset.id === selectedRangeFilter)?.label ||
        'Período personalizado',
    ],
  ].filter(Boolean)
  const activeFilters = activeFilterChips.length + Number(Boolean(search.trim()))

  const removeActiveFilter = (filterId) => {
    if (filterId === 'account') setAccountFilter('all')
    if (filterId === 'type') setTypeFilter('all')
    if (filterId === 'category') setCatFilter('all')
    if (filterId === 'payment') setPayFilter('all')
    if (filterId === 'status') setPaymentStatusFilter('all')
    if (filterId === 'review') setCategoryReviewOnly(false)
    if (filterId === 'date') setDateRange(getCurrentMonthRange())
    setPage(1)
  }

  const handleEdit = (tx) => {
    if (isTransactionSeries(tx)) {
      setSeriesAction({
        mode: 'edit',
        transaction: tx,
      })
      return
    }

    setEditingTx(tx)
    setModalOpen(true)
  }

  const handleDeleteRequest = (tx) => {
    if (isTransactionSeries(tx)) {
      setSeriesAction({
        mode: 'delete',
        transaction: tx,
      })
      return
    }

    setDeleteId(tx.id)
  }

  const handleNew = () => {
    setEditingTx(null)
    setModalOpen(true)
  }

  const handleCsvImport = async (items) => {
    const ids = await importTransactionBatch(items)
    setLastImportIds(ids || [])
    return ids
  }

  const handleUndoImport = async () => {
    if (!lastImportIds?.length) return

    const ids = lastImportIds
    setLastImportIds(null)
    try {
      await removeTransactionBatch(ids)
    } catch (error) {
      setLastImportIds(ids)
      throw error
    }
  }
  const handleClose = () => {
    setModalOpen(false)
    setEditingTx(null)
  }
  const handleDelete = async () => {
    if (!deleteId) return
    await removeTransaction(deleteId)
    setDeleteId(null)
  }
  const handleTogglePayment = async (transaction) => {
    const isPaid = canLinkAccount(transaction)
      ? accountSettlementState(transaction) === 'confirmed'
      : isTransactionPaid(transaction)
    setPaymentUpdatingIds((current) => new Set(current).add(transaction.id))
    try {
      await setTransactionPaymentStatus(transaction.id, !isPaid)
      if (!isPaid && isPayableExpense(transaction)) {
        // Oferecer o comprovante somente após confirmar que o pagamento foi salvo.
        // O usuário pode fechar sem anexar; nada muda no status financeiro.
        openAttachmentManager(transaction, 'payment')
      }
    } catch {
      // O contexto já apresenta o erro de persistência.
    } finally {
      setPaymentUpdatingIds((current) => {
        const next = new Set(current)
        next.delete(transaction.id)
        return next
      })
    }
  }
  const togglePaymentSelection = (transaction) => {
    if (
      !selectedPaymentIds.has(transaction.id) &&
      selectedPaymentTransactions.length >= PAYMENT_BATCH_LIMIT
    ) {
      showNotification(`Selecione até ${PAYMENT_BATCH_LIMIT} pagamentos por ação.`, 'info')
      return
    }

    setSelectedPaymentIds((current) => {
      const next = new Set(current)

      if (next.has(transaction.id)) {
        next.delete(transaction.id)
      } else {
        next.add(transaction.id)
      }

      return next
    })
  }

  const selectVisiblePayments = () => {
    setSelectedPaymentIds(
      new Set(bulkPaymentCandidates.slice(0, PAYMENT_BATCH_LIMIT).map(({ id }) => id)),
    )
  }

  const preparePayment = (intent, build) => {
    if (pendingPaymentRef.current.intent !== intent) {
      pendingPaymentRef.current = { intent, operation: build() }
    }
    return pendingPaymentRef.current.operation
  }

  const handleBulkPaymentStatus = async (targetStatus) => {
    const operation = preparePayment(
      [
        targetStatus,
        ...selectedPaymentTransactions.map((item) => `${item.id}:${item.settlementRevision ?? 0}`),
      ].join(),
      () => buildPaymentBulkOperation(selectedPaymentTransactions, targetStatus),
    )

    if (!operation.changes.length) {
      pendingPaymentRef.current = {}
      showNotification('Nenhuma alteração necessária.', 'info')
      return
    }

    setBulkPaymentUpdating(true)

    try {
      await commitPaymentStatusOperation(operation)
      pendingPaymentRef.current = {}
      setLastPaymentOperation(operation)
      setSelectedPaymentIds(new Set())
    } catch {
      // O contexto já apresenta o erro de persistência.
    } finally {
      setBulkPaymentUpdating(false)
    }
  }

  const handleUndoPaymentOperation = async () => {
    if (!lastPaymentOperation) return

    const undo = preparePayment(`undo:${lastPaymentOperation.operationId}`, () =>
      buildPaymentUndoOperation(lastPaymentOperation),
    )

    setBulkPaymentUpdating(true)

    try {
      await commitPaymentStatusOperation(undo)
      pendingPaymentRef.current = {}
      setLastPaymentOperation(null)
      setSelectedPaymentIds(new Set())
    } catch {
      // O contexto já apresenta o erro de persistência.
    } finally {
      setBulkPaymentUpdating(false)
    }
  }

  const clearFilters = () => {
    setAccountFilter('all')
    setTypeFilter('all')
    setCatFilter('all')
    setPayFilter('all')
    setPaymentStatusFilter('all')
    setCategoryReviewOnly(false)
    setDateRange(getCurrentMonthRange())
    setSearch('')
    setPage(1)
  }

  const persistSavedViews = (nextViews) => {
    if (!user?.uid || typeof window === 'undefined') return false
    const persisted = writeSavedTransactionViews(user.uid, nextViews, window.localStorage)
    setSavedViews(persisted)
    return true
  }

  const saveCurrentView = (name) => {
    try {
      const view = createSavedTransactionView(
        name,
        {
          typeFilter,
          catFilter,
          payFilter,
          paymentStatusFilter,
          datePreset: currentDatePreset,
          dateRange,
        },
        savedViews,
      )
      persistSavedViews([...savedViews, view])
      showNotification('Visão salva para reutilizar depois.')
      return true
    } catch (error) {
      showNotification(error.message || 'Não foi possível salvar a visão.', 'warning')
      return false
    }
  }

  const applySavedView = (view) => {
    setAccountFilter('all')
    const filters = view?.filters || {}
    const preset = RANGE_FILTERS.find((item) => item.id === filters.datePreset)
    const categoryStillExists =
      filters.catFilter === 'all' ||
      categories.some((category) => category.id === filters.catFilter)

    setTypeFilter(filters.typeFilter || 'all')
    setCatFilter(categoryStillExists ? filters.catFilter || 'all' : 'all')
    setPayFilter(filters.payFilter || 'all')
    setPaymentStatusFilter(filters.paymentStatusFilter || 'all')
    setDateRange(preset ? preset.getRange() : filters.dateRange || { from: '', to: '' })
    setSearch('')
    setPage(1)
    setShowFilters(true)

    if (!categoryStillExists) {
      showNotification(
        'A categoria salva não existe mais; os outros filtros foram aplicados.',
        'info',
      )
    }
  }

  const deleteSavedView = (viewId) => {
    const nextViews = removeSavedTransactionView(savedViews, viewId)
    persistSavedViews(nextViews)
  }

  const dateGroupMeta = (dateStr) => {
    const date = new Date(dateStr + 'T00:00:00')
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const yesterday = new Date(today)
    yesterday.setDate(today.getDate() - 1)

    const relative =
      date.toDateString() === today.toDateString()
        ? 'Hoje'
        : date.toDateString() === yesterday.toDateString()
          ? 'Ontem'
          : format(date, 'EEEE', { locale: ptBR })

    return {
      relative: relative.charAt(0).toUpperCase() + relative.slice(1),
      day: format(date, 'dd'),
      month: format(date, 'MMM', { locale: ptBR }).replace('.', ''),
      full: format(date, "d 'de' MMMM 'de' yyyy", { locale: ptBR }),
    }
  }

  const changeView = (view) => {
    const next = new URLSearchParams(searchParams)
    if (view === 'cards') {
      next.set('view', 'cards')
    } else {
      next.delete('view')
      next.delete('card')
      next.delete('manage')
      if (next.get('month')) setDateRange(monthRange(next.get('month')))
    }
    setSearchParams(next)
  }

  if (invoiceView) {
    return (
      <div
        data-tour="transactions"
        className="operational-page transactions-premium mx-auto min-w-0 max-w-[1600px] space-y-4 pb-28 lg:pb-6"
      >
        <TransactionPageIntro invoiceView count={filtered.length} onNew={handleNew} />
        <TransactionViewSwitcher invoiceView onChange={changeView} />
        <React.Suspense
          fallback={
            <p role="status" className="text-sm text-[--text-tertiary]">
              Carregando faturas…
            </p>
          }
        >
          <CreditCardsDashboard
            initialMonth={searchParams.get('month')}
            initialCardId={searchParams.get('card')}
            manageCards={searchParams.get('manage') === 'cards'}
          />
        </React.Suspense>
        <TransactionMobileAction onNew={handleNew} />
        <TransactionForm
          isOpen={modalOpen}
          onClose={handleClose}
          transaction={editingTx}
          initialPaymentMethod="credit_card"
          initialCardId={searchParams.get('card') || ''}
        />
      </div>
    )
  }

  return (
    <div
      data-tour="transactions"
      className="operational-page transactions-premium mx-auto min-w-0 max-w-[1600px] space-y-4 pb-28 lg:pb-6"
    >
      {/* Header */}
      <TransactionPageIntro invoiceView={false} count={filtered.length} onNew={handleNew} />
      {/* Ações completas no desktop; no celular, o botão flutuante abre a transação. */}
      <div className="hidden items-center justify-end gap-2 sm:flex">
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<Upload size={14} />}
            onClick={() => setImportModal(true)}
          >
            Importar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<Download size={14} />}
            onClick={() => exportToCSV(filtered)}
          >
            CSV
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<FileText size={14} />}
            onClick={() => exportToPDF(filtered, summary)}
          >
            PDF
          </Button>
        </div>
      </div>

      <TransactionViewSwitcher invoiceView={false} onChange={changeView} />

      <div className="rounded-3xl border border-[--border-default] bg-[--bg-surface] p-3 sm:p-4">
        {visibleMonthKey ? (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              aria-label="Ver mês anterior"
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-[--border-subtle] text-[--text-secondary] transition-colors hover:border-[--brand-400] hover:bg-[--brand-50] hover:text-[--text-brand]"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <div className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-[--text-tertiary]">
                <CalendarDays size={13} />
                Mês em foco
              </div>
              <p className="mt-1 truncate text-lg font-black text-[--text-primary] sm:text-xl">
                {monthTitle(visibleMonthKey)}
              </p>
              <p className="mt-0.5 text-xs text-[--text-tertiary]">
                {summary.count} {summary.count === 1 ? 'lançamento' : 'lançamentos'} nos totais
                deste recorte
              </p>
              {visibleMonthKey !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => {
                    setDateRange(getCurrentMonthRange())
                    setPage(1)
                  }}
                  className="mt-1 text-xs font-bold text-[--text-brand] hover:underline"
                >
                  Voltar ao mês atual
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigateMonth(1)}
              aria-label="Ver próximo mês"
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-[--border-subtle] text-[--text-secondary] transition-colors hover:border-[--brand-400] hover:bg-[--brand-50] hover:text-[--text-brand]"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-[--text-tertiary]">
                Período filtrado
              </p>
              <p className="mt-1 text-base font-black text-[--text-primary]">
                {RANGE_FILTERS.find((item) => item.id === selectedRangeFilter)?.label ||
                  'Período personalizado'}
              </p>
              <p className="mt-0.5 text-xs text-[--text-tertiary]">
                {dateRange.from || 'Início'} → {dateRange.to || 'Hoje'}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDateRange(getCurrentMonthRange())
                setPage(1)
              }}
            >
              Voltar à navegação mensal
            </Button>
          </div>
        )}
      </div>

      {lastImportIds.length > 0 && (
        <div className="transaction-import-undo">
          <p>
            Importadas: {lastImportIds.length}{' '}
            {lastImportIds.length === 1 ? 'transação' : 'transações'}.
          </p>
          <Button variant="ghost" size="xs" onClick={handleUndoImport}>
            Desfazer importação
          </Button>
        </div>
      )}

      {/* Cards de resumo */}
      <div className="operational-summary-grid grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            label: 'Receitas',
            value: summary.income,
            color: 'var(--success-icon)',
            icon: <TrendingUp size={13} />,
          },
          {
            label: 'Despesas',
            value: summary.expenses,
            color: 'var(--danger-icon)',
            icon: <TrendingDown size={13} />,
          },
          {
            label: 'Resultado',
            value: summary.balance,
            color: summary.balance >= 0 ? 'var(--brand-600)' : 'var(--danger-icon)',
            icon: <ArrowLeftRight size={13} />,
          },
          {
            label: 'Poupado no período',
            value: summary.savings,
            color: 'var(--brand-600)',
            icon: <PiggyBank size={13} />,
          },
        ].map((s) => (
          <div
            key={s.label}
            className="operational-summary-card flex min-w-0 items-center gap-2 rounded-2xl border border-[--border-default] bg-[--bg-surface] p-3"
          >
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: s.color + '18', color: s.color }}
            >
              {s.icon}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[--text-tertiary] leading-none mb-0.5">{s.label}</p>
              <p
                className="break-words text-xs font-black tabular-nums [overflow-wrap:anywhere] min-[390px]:text-sm"
                style={{ color: s.color }}
              >
                {formatCurrency(s.value)}
              </p>
            </div>
          </div>
        ))}
      </div>

      {expenseComposition.length > 0 && (
        <section
          aria-label="Composição dos gastos filtrados"
          className="category-composition-panel rounded-3xl border border-[--border-default] bg-[--bg-surface] p-4 sm:p-5"
        >
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-[--text-brand]">
                Leitura do período
              </p>
              <h2 className="mt-1 text-base font-black text-[--text-primary]">
                Onde estão os gastos
              </h2>
              <p className="mt-1 text-xs text-[--text-tertiary]">
                Atualizado pelos filtros selecionados. Selecione uma categoria para ver seus
                lançamentos.
              </p>
            </div>
            {catFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setCatFilter('all')
                  setPage(1)
                }}
                className="min-h-9 rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-secondary] hover:bg-[--bg-hover]"
              >
                Todas as categorias
              </button>
            )}
          </div>
          <CategoryCompositionVisual
            items={expenseComposition}
            selectedCategoryId={catFilter}
            onSelect={(categoryId) => {
              setCatFilter(categoryId)
              setPage(1)
            }}
          />
        </section>
      )}

      {categoryReviewQueue.length > 0 && (
        <CategoryReviewNotice
          summary={categoryReviewSummary}
          reviewActive={categoryReviewOnly}
          onReview={() => {
            setCategoryReviewOnly((value) => !value)
            setPage(1)
          }}
        />
      )}

      {/* Busca + filtros */}
      <div className="transaction-tools space-y-2">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[--text-tertiary]"
              size={15}
            />
            <input
              type="text"
              placeholder="Buscar transação..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="w-full bg-[--bg-surface] border border-[--border-default] rounded-2xl pl-9 pr-9 py-2.5 text-sm
                text-[--text-primary] placeholder:text-[--text-tertiary] focus:outline-none focus:ring-2
                focus:ring-[--brand-500] transition-all"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[--text-tertiary] hover:text-[--text-secondary]"
                aria-label="Limpar busca"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            onClick={() => setSortAsc((v) => !v)}
            className="p-2.5 rounded-2xl border border-[--border-default] bg-[--bg-surface] text-[--text-tertiary] hover:text-[--text-primary] hover:border-[--brand-500] transition-all"
            title={sortAsc ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}
            aria-label={sortAsc ? 'Ordenar por mais recentes' : 'Ordenar por mais antigos'}
          >
            <ArrowUpDown size={15} />
          </button>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2.5 rounded-2xl border text-sm font-medium transition-all
              ${
                showFilters || activeFilters > 0
                  ? 'bg-[--brand-600] text-[--on-primary] border-[--brand-600]'
                  : 'bg-[--bg-surface] border-[--border-default] text-[--text-secondary] hover:border-[--brand-500]'
              }`}
            aria-expanded={showFilters}
            aria-controls="transaction-filters"
            aria-label={`Filtros${activeFilters ? `, ${activeFilters} ativos` : ''}`}
          >
            <Filter size={14} />
            <span className="hidden sm:inline">Filtros</span>
            {activeFilters > 0 && (
              <span className="w-4 h-4 rounded-full bg-white/30 text-white text-xs font-black flex items-center justify-center">
                {activeFilters}
              </span>
            )}
          </button>
        </div>

        <TransactionSavedViews
          views={savedViews}
          canSave={savableFilterCount > 0}
          onApply={applySavedView}
          onSave={saveCurrentView}
          onDelete={deleteSavedView}
        />

        {activeFilterChips.length > 0 && (
          <div className="transaction-active-filters">
            <span className="transaction-active-filters__label">Filtros ativos</span>
            {activeFilterChips.map((filter) => (
              <button
                key={filter[0]}
                type="button"
                onClick={() => removeActiveFilter(filter[0])}
                className="transaction-active-filter"
                aria-label={`Remover filtro ${filter[1]}`}
              >
                <span>{filter[1]}</span>
                <X size={11} />
              </button>
            ))}
            <button
              type="button"
              onClick={clearFilters}
              className="transaction-active-filters__clear"
            >
              Limpar todos
            </button>
          </div>
        )}

        {/* Filtros expandíveis */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div
                id="transaction-filters"
                className="grid grid-cols-1 gap-2 rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-3 min-[420px]:grid-cols-2 sm:grid-cols-3"
              >
                <div>
                  <label htmlFor="transaction-account-filter">Conta</label>
                  <select
                    id="transaction-account-filter"
                    className="w-full rounded-lg bg-[--bg-surface] border border-[--border-default] p-2"
                    value={accountFilter}
                    onChange={(e) => {
                      setAccountFilter(e.target.value)
                      setPage(1)
                    }}
                  >
                    <option value="all">Todas as contas</option>
                    <option value="none">Sem conta vinculada</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.archived ? ' (arquivada)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Tipo */}
                <div>
                  <label
                    htmlFor="transaction-type-filter"
                    className="text-xs font-semibold text-[--text-tertiary] uppercase tracking-wider block mb-1"
                  >
                    Tipo
                  </label>
                  <select
                    id="transaction-type-filter"
                    value={typeFilter}
                    onChange={(e) => {
                      setTypeFilter(e.target.value)
                      setPage(1)
                    }}
                    className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-2.5 py-2 text-xs text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  >
                    <option value="all">Todos</option>
                    <option value="income">Receitas</option>
                    <option value="expense">Despesas</option>
                    <option value="transfer">Transferências</option>
                    <option value="savings">Aportes / reserva</option>
                  </select>
                </div>
                {/* Categoria */}
                <div>
                  <label
                    htmlFor="transaction-category-filter"
                    className="text-xs font-semibold text-[--text-tertiary] uppercase tracking-wider block mb-1"
                  >
                    Categoria
                  </label>
                  <select
                    id="transaction-category-filter"
                    value={catFilter}
                    onChange={(e) => {
                      setCatFilter(e.target.value)
                      setPage(1)
                    }}
                    className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-2.5 py-2 text-xs text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  >
                    <option value="all">Todas</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Pagamento */}
                <div>
                  <label
                    htmlFor="transaction-payment-filter"
                    className="text-xs font-semibold text-[--text-tertiary] uppercase tracking-wider block mb-1"
                  >
                    Forma de pagamento
                  </label>
                  <select
                    id="transaction-payment-filter"
                    value={payFilter}
                    onChange={(e) => {
                      setPayFilter(e.target.value)
                      setPage(1)
                    }}
                    className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-2.5 py-2 text-xs text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  >
                    <option value="all">Todos</option>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Status de pagamento */}
                <div>
                  <label
                    htmlFor="transaction-payment-status-filter"
                    className="text-xs font-semibold text-[--text-tertiary] uppercase tracking-wider block mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="transaction-payment-status-filter"
                    value={paymentStatusFilter}
                    onChange={(e) => {
                      setPaymentStatusFilter(e.target.value)
                      setPage(1)
                    }}
                    className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-2.5 py-2 text-xs text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  >
                    <option value="all">Todos</option>
                    <option value="unknown">A revisar</option>
                    <option value="to_pay">A pagar</option>
                    <option value="pending">Pendentes</option>
                    <option value="partial">Parciais</option>
                    <option value="overdue">Atrasadas</option>
                    <option value="paid">Pagas</option>
                    <option value="cancelled">Canceladas</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="transaction-range-filter"
                    className="text-xs font-semibold text-[--text-tertiary] uppercase tracking-wider block mb-1"
                  >
                    Período
                  </label>
                  <select
                    id="transaction-range-filter"
                    value={selectedRangeFilter}
                    onChange={(event) => applyRangeFilter(event.target.value)}
                    className="w-full bg-[--bg-surface] border border-[--border-default] rounded-xl px-2.5 py-2 text-xs text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
                  >
                    <option value="month">Mês exibido</option>
                    <option value="last_3_months">Últimos 3 meses</option>
                    <option value="current_year">Este ano</option>
                    <option value="all">Todos</option>
                    <option value="custom">Personalizado</option>
                  </select>
                </div>

                {/* O seletor compartilhado evita dependência do calendário do navegador. */}
                <div className="grid grid-cols-1 gap-2 min-[420px]:col-span-2 min-[420px]:grid-cols-2">
                  <Input
                    id="transaction-date-from"
                    label="De"
                    type="date"
                    value={dateRange.from}
                    onChange={(event) => {
                      const from = event.target.value
                      setDateRange({ from, to: defaultDateRangeEnd(from) })
                      setPage(1)
                    }}
                    className="text-xs"
                  />
                  <Input
                    id="transaction-date-to"
                    label="Até"
                    type="date"
                    value={dateRange.to}
                    min={dateRange.from || undefined}
                    onChange={(event) => {
                      setDateRange((current) => ({ ...current, to: event.target.value }))
                      setPage(1)
                    }}
                    className="text-xs"
                  />
                </div>
                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    onClick={clearFilters}
                    className="min-h-11 px-2 text-xs text-[--text-tertiary] hover:text-[--danger-text] transition-colors"
                  >
                    Limpar tudo
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {(bulkPaymentCandidates.length > 0 || lastPaymentOperation) && (
        <div className="rounded-2xl border border-[--border-default] bg-[--bg-surface] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[--text-primary]">Ações de pagamento em massa</p>
              <p className="mt-0.5 text-xs text-[--text-tertiary]">
                Selecione despesas manuais. Compras vinculadas a cartões continuam sendo controladas
                pela fatura.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {bulkPaymentCandidates.length > 0 && (
                <button
                  type="button"
                  disabled={bulkPaymentUpdating}
                  onClick={selectVisiblePayments}
                  className="min-h-10 rounded-xl border border-[--border-default] px-3 text-xs font-semibold text-[--text-secondary] hover:border-[--brand-500] disabled:opacity-50"
                >
                  {bulkPaymentCandidates.length > PAYMENT_BATCH_LIMIT
                    ? `Selecionar ${PAYMENT_BATCH_LIMIT} de ${bulkPaymentCandidates.length}`
                    : `Selecionar visíveis (${bulkPaymentCandidates.length})`}
                </button>
              )}

              {lastPaymentOperation && (
                <button
                  type="button"
                  disabled={bulkPaymentUpdating}
                  onClick={handleUndoPaymentOperation}
                  className="min-h-10 rounded-xl border border-[--warning-border] bg-[--warning-bg] px-3 text-xs font-bold text-[--warning-text] disabled:opacity-50"
                >
                  Desfazer última ação
                </button>
              )}
            </div>
          </div>

          {paymentStatusFilter === PAYMENT_STATUS.UNKNOWN && bulkPaymentCandidates.length > 0 && (
            <p className="mt-2 rounded-xl bg-[--warning-bg] px-3 py-2 text-xs text-[--warning-text]">
              Revisão de legado: nada é convertido automaticamente. Selecione somente os itens que
              você confirmou.
            </p>
          )}

          {selectedPaymentTransactions.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[--border-subtle] pt-3">
              <span className="text-xs font-bold text-[--text-primary]">
                {selectedPaymentTransactions.length}{' '}
                {selectedPaymentTransactions.length === 1 ? 'selecionada' : 'selecionadas'}
              </span>

              <button
                type="button"
                disabled={bulkPaymentUpdating}
                onClick={() => handleBulkPaymentStatus(PAYMENT_STATUS.PAID)}
                className="min-h-10 rounded-xl border border-[--success-border] bg-[--success-bg] px-3 text-xs font-bold text-[--success-text] disabled:opacity-50"
              >
                Marcar como pagas
              </button>

              <button
                type="button"
                disabled={bulkPaymentUpdating}
                onClick={() => handleBulkPaymentStatus(PAYMENT_STATUS.PENDING)}
                className="min-h-10 rounded-xl border border-[--warning-border] bg-[--warning-bg] px-3 text-xs font-bold text-[--warning-text] disabled:opacity-50"
              >
                Marcar como pendentes
              </button>

              <button
                type="button"
                disabled={bulkPaymentUpdating}
                onClick={() => setSelectedPaymentIds(new Set())}
                className="min-h-10 px-2 text-xs text-[--text-tertiary] hover:text-[--text-primary]"
              >
                Limpar seleção
              </button>
            </div>
          )}

          <p className="mt-2 text-xs text-[--text-tertiary]">
            Ações em massa ficam registradas no histórico da transação. A última ação pode ser
            desfeita nesta tela.
          </p>
        </div>
      )}

      <p className="px-1 text-xs text-[--text-tertiary]">
        Parcelas são exibidas pelo mês do vencimento; demais movimentos, pela data da transação. O
        mesmo período é usado nos indicadores e orçamentos.
      </p>

      {/* Lista agrupada por data */}
      <div className="transaction-list-surface overflow-hidden rounded-2xl border border-[--border-default] bg-[--bg-surface]">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<ArrowLeftRight />}
              title="Nenhuma transação"
              description={
                activeFilters > 0 ? 'Tente ajustar os filtros.' : 'Adicione sua primeira transação.'
              }
              action={
                <Button variant="primary" icon={<Plus />} size="sm" onClick={handleNew}>
                  Adicionar
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <AnimatePresence>
              {grouped.map(([date, txs]) => {
                const daily = summarizeTransactions(txs)
                return (
                  <div key={date}>
                    {(() => {
                      const meta = dateGroupMeta(date)
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[--border-subtle] bg-[--bg-subtle] px-3 py-3 sm:px-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-11 w-11 flex-shrink-0 flex-col items-center justify-center rounded-2xl border border-[--border-default] bg-[--bg-surface]">
                              <span className="text-base font-black leading-none text-[--text-primary]">
                                {meta.day}
                              </span>
                              <span className="mt-0.5 text-xs font-black uppercase tracking-wider text-[--text-tertiary]">
                                {meta.month}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-black text-[--text-primary]">
                                {meta.relative}
                              </p>
                              <p className="truncate text-xs text-[--text-tertiary]">
                                {meta.full} · {txs.length}{' '}
                                {txs.length === 1 ? 'movimento' : 'movimentos'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {daily.income > 0 && (
                              <span className="rounded-full bg-[--success-bg] px-2 py-1 text-xs font-black text-[--success-text]">
                                +{formatCurrency(daily.income)}
                              </span>
                            )}
                            {daily.expenses > 0 && (
                              <span className="rounded-full bg-[--danger-bg] px-2 py-1 text-xs font-black text-[--danger-text]">
                                −{formatCurrency(daily.expenses)}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                    <div className="divide-y divide-[--border-subtle]">
                      {txs.map((tx) => (
                        <TxRow
                          key={tx.id}
                          tx={tx}
                          cat={categories.find((category) => category.id === tx.categoryId)}
                          card={creditCards.find((card) => card.id === tx.cardId)}
                          onEdit={handleEdit}
                          onDelete={handleDeleteRequest}
                          onOpenAttachments={(transaction) =>
                            openAttachmentManager(
                              transaction,
                              isTransactionPaid(transaction) ? 'payment' : 'transaction',
                            )
                          }
                          onTogglePayment={handleTogglePayment}
                          paymentUpdating={paymentUpdatingIds.has(tx.id)}
                          paymentState={getTransactionPaymentState(tx, paymentStatusIndex)}
                          paymentSelected={selectedPaymentIds.has(tx.id)}
                          onPaymentSelect={togglePaymentSelection}
                          categoryReview={categoryReviewIndex.get(tx.id)}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </AnimatePresence>

            {hasMore && (
              <div className="p-4 text-center border-t border-[--border-subtle]">
                <button
                  onClick={() => setPage((p) => p + 1)}
                  className="flex items-center gap-1.5 mx-auto text-sm text-[--text-brand] hover:underline font-medium"
                >
                  <ChevronDown size={14} />
                  Carregar mais ({filtered.length - page * PER_PAGE} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* FAB mobile */}
      <TransactionMobileAction onNew={handleNew} />

      <TransactionForm isOpen={modalOpen} onClose={handleClose} transaction={editingTx} />

      <TransactionAttachmentManager
        transaction={attachmentTransaction}
        isOpen={Boolean(attachmentTransaction)}
        initialKind={attachmentKind}
        onClose={() => setAttachmentTransaction(null)}
      />

      <TransactionSeriesModal
        isOpen={Boolean(seriesAction)}
        mode={seriesAction?.mode}
        transaction={seriesAction?.transaction}
        transactions={transactions}
        categories={categories}
        onApply={applyTransactionSeriesOperation}
        onClose={() => setSeriesAction(null)}
      />

      {/* Modal confirmar exclusão */}
      <Modal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        title="Excluir transação"
        size="sm"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setDeleteId(null)}>
              Cancelar
            </Button>
            <Button variant="danger" fullWidth onClick={handleDelete}>
              Excluir
            </Button>
          </div>
        }
      >
        <p className="text-[--text-secondary] text-sm">
          Tem certeza? Esta ação não pode ser desfeita.
        </p>
      </Modal>

      <TransactionCsvImportModal
        isOpen={importModal}
        onClose={() => setImportModal(false)}
        categories={categories}
        existingTransactions={transactions}
        onImport={handleCsvImport}
      />
    </div>
  )
}
