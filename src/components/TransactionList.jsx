// src/components/TransactionList.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import {
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  X,
  FileText,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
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
import TransactionRow from './TransactionRow'
import TransactionAttachmentManager from './TransactionAttachmentManager'
import TransactionSeriesModal from './TransactionSeriesModal'
import TransactionCsvImportModal from './TransactionCsvImportModal'
import TransactionBulkPayments from './TransactionBulkPayments'
import TransactionSavedViews from './TransactionSavedViews'
import {
  TransactionMobileAction,
  TransactionPageHeader,
  TransactionViewSwitcher,
} from './TransactionPageHeader'
import { SpendingByCategory, TransactionSummary } from './TransactionSummary'
import CategoryReviewNotice from './CategoryReviewNotice'
import { dateGroupMeta } from '../domain/dateGroups'
import { categoryCompositionFromTransactions } from '../domain/categoryComposition'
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
import { getTransactionLedgerDate } from '../domain/transactionDates'
import { searchWords, transactionMatchesSearch } from '../domain/textSearch'
import { buildCategoryReviewQueue, summarizeCategoryReviews } from '../domain/categoryReview'
import { getKind, TRANSACTION_KIND } from '../domain/transactionKind'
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
  const toolsRef = useRef(null)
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
    const words = searchWords(search)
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
      return transactionMatchesSearch(tx, words)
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
        unknown: 'Para confirmar',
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
      showNotification('Filtro salvo.')
      return true
    } catch (error) {
      showNotification(error.message || 'Não foi possível salvar o filtro.', 'warning')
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
        <TransactionPageHeader invoiceView onNew={handleNew} />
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
      <TransactionPageHeader invoiceView={false} onNew={handleNew}>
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
      </TransactionPageHeader>

      <TransactionViewSwitcher invoiceView={false} onChange={changeView} />

      <div className="aurora-card rounded-3xl p-3 sm:p-4">
        {visibleMonthKey ? (
          <div
            role="group"
            aria-label="Mês exibido"
            className="flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              aria-label="Ver mês anterior"
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-[--border-subtle] text-[--text-secondary] transition-colors hover:border-[--brand-400] hover:bg-[--brand-50] hover:text-[--text-brand]"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="text-base font-black text-[--text-primary] min-[360px]:text-lg sm:text-xl">
                {monthTitle(visibleMonthKey)}
              </p>
              <p className="mt-0.5 text-xs text-[--text-tertiary]">
                {summary.count} {summary.count === 1 ? 'lançamento' : 'lançamentos'}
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
          <Button variant="ghost" size="sm" onClick={handleUndoImport}>
            Desfazer importação
          </Button>
        </div>
      )}

      <TransactionSummary summary={summary} />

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
      <div ref={toolsRef} tabIndex={-1} className="transaction-tools space-y-2 outline-none">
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

        <p role="status" className="px-1 text-xs text-[--text-tertiary] empty:hidden">
          {activeFilters > 0 &&
            `${filtered.length} ${filtered.length === 1 ? 'lançamento encontrado' : 'lançamentos encontrados'}`}
        </p>

        {(savedViews.length > 0 || savableFilterCount > 0) && (
          <TransactionSavedViews
            views={savedViews}
            canSave={savableFilterCount > 0}
            onApply={applySavedView}
            onSave={saveCurrentView}
            onDelete={deleteSavedView}
          />
        )}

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
                    <option value="unknown">Para confirmar</option>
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

      {/* Lista agrupada por data */}
      <div className="aurora-card aurora-card--elevated transaction-list-surface overflow-hidden rounded-3xl">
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
                const meta = dateGroupMeta(date)
                return (
                  <div key={date}>
                    <div className="flex items-center justify-between gap-3 border-b border-[--border-subtle] bg-[--bg-subtle] px-3 py-2 sm:px-4">
                      <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-xs text-[--text-secondary]">
                        <span className="text-sm font-black text-[--text-primary]">
                          {meta.day} {meta.month}
                        </span>
                        <span>{meta.relative}</span>
                      </p>
                      {/* Com um lançamento só, o total do dia repetiria o valor da linha. */}
                      {txs.length > 1 && (
                        <p className="flex flex-wrap justify-end gap-x-2 text-xs font-bold tabular-nums">
                          {daily.income > 0 && (
                            <span className="text-[--success-text]">
                              +{formatCurrency(daily.income)}
                            </span>
                          )}
                          {daily.expenses > 0 && (
                            <span className="text-[--danger-text]">
                              −{formatCurrency(daily.expenses)}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="divide-y divide-[--border-subtle]">
                      {txs.map((tx) => (
                        <TransactionRow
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
                          selecting={selectedPaymentTransactions.length > 0}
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

      <TransactionBulkPayments
        candidateCount={bulkPaymentCandidates.length}
        selectedCount={selectedPaymentTransactions.length}
        reviewingLegacy={paymentStatusFilter === PAYMENT_STATUS.UNKNOWN}
        canUndo={Boolean(lastPaymentOperation)}
        disabled={bulkPaymentUpdating}
        onSelect={selectVisiblePayments}
        onMark={handleBulkPaymentStatus}
        onUndo={handleUndoPaymentOperation}
        onClear={() => setSelectedPaymentIds(new Set())}
      />

      {expenseComposition.length > 0 && (
        <SpendingByCategory
          items={expenseComposition}
          selectedCategoryId={catFilter}
          onSelect={(categoryId) => {
            setCatFilter(categoryId)
            setPage(1)
            toolsRef.current?.scrollIntoView({ block: 'start' })
            toolsRef.current?.focus({ preventScroll: true })
          }}
        />
      )}

      {/* FAB mobile */}
      {selectedPaymentTransactions.length === 0 && <TransactionMobileAction onNew={handleNew} />}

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
