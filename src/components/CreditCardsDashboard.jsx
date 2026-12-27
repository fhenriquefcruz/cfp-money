import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  CircleDollarSign,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ReceiptText,
  Settings2,
} from 'lucide-react'
import { useCreditCards, useInvoiceEvents, useTransactions } from '../contexts/AppContext'
import { buildCreditCardCenter, monthKeyFromDate, shiftMonthKey } from '../domain/creditCardCenter'
import { summarizeCardLinks } from '../domain/cardLinkageSummary'
import { auditLoadedCardInvoices } from '../domain/cardInvoiceReadOnlyAudit'
import { summarizeCardInstallments } from '../domain/cardInstallments'
import { formatCurrency, formatDate } from '../utils'
import { Card } from './ui'
import CardInstallmentsSection from './CardInstallmentsSection'
import InvoiceLifecycleModal from './InvoiceLifecycleModal'
import CreditCardsSettingsCard from './CreditCardsSettingsCard'
import PremiumGate from './PremiumGate'
import MonthPicker from './MonthPicker'
import CategoryIcon from './CategoryIcon'

const CardReconciliationModal = React.lazy(() => import('./CardReconciliationModal'))

const STATUS = {
  forming: ['Em formação', 'bg-[--brand-100] text-[--brand-700]'],
  closed: ['Fechada', 'bg-[--warning-bg] text-[--warning-text]'],
  due_today: ['Vence hoje', 'bg-[--danger-bg] text-[--danger-text]'],
  partially_paid: ['Parcial', 'bg-[--brand-100] text-[--brand-700]'],
  paid: ['Paga', 'bg-[--success-bg] text-[--success-text]'],
  overdue: ['Vencida', 'bg-[--danger-bg] text-[--danger-text]'],
  overdue_partial: ['Vencida parcial', 'bg-[--danger-bg] text-[--danger-text]'],
  overpaid: ['Crédito', 'bg-[--success-bg] text-[--success-text]'],
  past_due: ['Vencimento passado', 'bg-[--bg-hover] text-[--text-secondary]'],
  future: ['Futura', 'bg-[--bg-hover] text-[--text-tertiary]'],
  empty: ['Sem lançamentos', 'bg-[--bg-hover] text-[--text-tertiary]'],
}

function SummaryCard({ icon: Icon, label, value, helper }) {
  return (
    <Card className="credit-cards-summary-card shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-[--text-tertiary]">
            {label}
          </p>
          <p className="mt-2 text-xl font-black tracking-tight text-[--text-primary]">{value}</p>
          <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">{helper}</p>
        </div>
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-[--brand-100] text-[--brand-600]">
          <Icon size={17} />
        </div>
      </div>
    </Card>
  )
}

function InvoiceCard({ invoice, installments, selected, onSelect }) {
  const [statusLabel, statusClass] = STATUS[invoice.status] || STATUS.empty
  const { card, dates, lifecycle } = invoice
  const cardLimit = Math.max(0, Number(card.limit) || 0)
  const hasInstallments = installments.total > 0 || installments.futureCount > 0
  const committed =
    lifecycle.remainingAmount +
    invoice.futureCommitmentTotal +
    installments.remaining +
    installments.futureRemaining
  const limitUsage = cardLimit ? Math.round((committed / cardLimit) * 100) : 0
  const limitExceeded = committed > cardLimit

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`credit-card-invoice-select w-full rounded-3xl border p-4 text-left transition-all ${
        selected
          ? 'border-[--brand-500] bg-[--brand-50] shadow-md'
          : 'border-[--border-default] bg-[--bg-surface] hover:-translate-y-0.5 hover:border-[--brand-300] hover:shadow-sm'
      }`}
      aria-pressed={selected}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[--brand-600] text-[--on-primary] shadow-sm">
          <CreditCard size={18} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-black text-[--text-primary]">
              {card.name}
              {card.last4 ? ` •••• ${card.last4}` : ''}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-black uppercase tracking-wide ${statusClass}`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="invoice-card__dates mt-3 grid grid-cols-2 gap-2">
            <div>
              <span>Fecha</span>
              <strong>{formatDate(dates.closingDate)}</strong>
            </div>
            <div>
              <span>Vence</span>
              <strong>{formatDate(dates.dueDate)}</strong>
            </div>
          </div>

          <div className="invoice-card__amounts mt-3 grid grid-cols-2 gap-2">
            <div>
              <span>Total deste mês</span>
              <strong>{formatCurrency(invoice.total)}</strong>
            </div>
            <div>
              <span>Falta pagar</span>
              <strong>{formatCurrency(lifecycle.remainingAmount)}</strong>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[--text-tertiary]">
            {invoice.itemCount} {invoice.itemCount === 1 ? 'lançamento' : 'lançamentos'} nesta
            fatura · {formatCurrency(lifecycle.paidAmount)} já pago · Histórico:{' '}
            {formatCurrency(invoice.allTime)}
          </p>

          {installments.total > 0 && (
            <p className="mt-2 text-xs text-[--text-tertiary]">
              Parcelas com pagamento próprio neste mês: {formatCurrency(installments.total)}
            </p>
          )}

          {invoice.futureCommitmentTotal > 0 && (
            <p className="mt-2 text-xs text-[--text-tertiary]">
              Parcelas e compras depois deste mês: {formatCurrency(invoice.futureCommitmentTotal)}
            </p>
          )}

          {cardLimit > 0 && (
            <div className="mt-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[--text-tertiary]">
                  Comprometido a partir {hasInstallments ? 'deste mês' : 'desta fatura'}
                </span>
                <strong
                  className={limitExceeded ? 'text-[--danger-text]' : 'text-[--text-primary]'}
                >
                  {limitUsage}%
                </strong>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[--bg-hover]">
                <div
                  className={`h-full rounded-full ${
                    limitExceeded ? 'bg-[--danger-icon]' : 'bg-[--brand-500]'
                  }`}
                  style={{ width: `${Math.min(100, limitUsage)}%` }}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-[--text-tertiary]">
                <span>
                  {formatCurrency(committed)} de {formatCurrency(cardLimit)}
                </span>
                <span>
                  {limitExceeded
                    ? `Excede em ${formatCurrency(committed - cardLimit)}`
                    : `Margem estimada ${formatCurrency(cardLimit - committed)}`}
                </span>
              </div>
            </div>
          )}

          {card.historicalOnly && (
            <p className="mt-2 text-xs leading-relaxed text-[--warning-text]">
              Cartão removido; histórico preservado.
            </p>
          )}
        </div>
      </div>
    </button>
  )
}

function TransactionRow({ transaction }) {
  const purchaseDate =
    transaction.purchaseDate || transaction.originalPurchaseDate || transaction.date

  return (
    <div className="credit-card-transaction flex min-w-0 flex-wrap items-center gap-3 border-b border-[--border-subtle] py-3 last:border-b-0 sm:flex-nowrap">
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
          {transaction.categoryName || 'Sem categoria'} · compra em {formatDate(purchaseDate)}
        </p>
      </div>

      <p className="max-w-full break-words text-right text-xs font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere] sm:flex-shrink-0">
        {formatCurrency(transaction.amount)}
      </p>
    </div>
  )
}

function CreditCardsCenterContent({ initialMonth, initialCardId, manageCards }) {
  const { transactions, loading: transactionsLoading } = useTransactions()
  const { creditCards, loading: creditCardsLoading } = useCreditCards()
  const { invoiceEvents, loading: invoiceEventsLoading, createInvoiceEvent } = useInvoiceEvents()
  const [selectedMonth, setSelectedMonth] = useState(
    /^\d{4}-\d{2}$/.test(initialMonth || '') ? initialMonth : monthKeyFromDate(),
  )
  const userSelectedMonthRef = useRef(Boolean(initialMonth))
  const [selectedCardId, setSelectedCardId] = useState(initialCardId || 'all')
  const [managingCardId, setManagingCardId] = useState(null)
  const [cardSettingsOpen, setCardSettingsOpen] = useState(Boolean(manageCards))
  const [reconciliationOpen, setReconciliationOpen] = useState(false)
  const [auditOpen, setAuditOpen] = useState(false)

  const center = useMemo(
    () =>
      buildCreditCardCenter({
        transactions,
        creditCards,
        invoiceEvents,
        selectedMonth,
        now: new Date(),
      }),
    [transactions, creditCards, invoiceEvents, selectedMonth],
  )

  const linkageAudit = useMemo(
    () => summarizeCardLinks({ transactions, creditCards }),
    [transactions, creditCards],
  )
  const { unlinkedPurchases, unlinkedTotal } = linkageAudit
  const diagnosticText = `${linkageAudit.saved} vínculos (${linkageAudit.historical} históricos) · ${linkageAudit.unlinked} sem cartão`
  const hasReversible = transactions.some((item) => item.cardReconciliation?.version === 1)

  const visibleInvoices =
    selectedCardId === 'all'
      ? center.invoices
      : center.invoices.filter((invoice) => invoice.card.id === selectedCardId)

  const visibleTransactions =
    selectedCardId === 'all'
      ? center.selectedTransactions
      : center.selectedTransactions.filter((transaction) => transaction.cardId === selectedCardId)

  const installments = useMemo(
    () => summarizeCardInstallments(transactions, selectedMonth, selectedCardId),
    [transactions, selectedMonth, selectedCardId],
  )
  const monthInstallments = useMemo(
    () => summarizeCardInstallments(transactions, selectedMonth),
    [transactions, selectedMonth],
  )
  const futureCount = center.futureCommitmentCount + monthInstallments.futureCount
  const itemCount = center.selectedItemCount + monthInstallments.items.length
  const forecast = center.forecast.map((item) => ({
    ...item,
    total: item.total + installments.totalFor(item.month),
  }))
  const forecastMax = Math.max(1, ...forecast.map((item) => item.total))

  const selectedInvoice = selectedCardId === 'all' ? null : visibleInvoices[0]
  const managedInvoice = center.invoices.find((invoice) => invoice.card.id === managingCardId)

  const loadingData = transactionsLoading || creditCardsLoading || invoiceEventsLoading
  const auditResult = auditOpen && !loadingData ? auditLoadedCardInvoices(center.invoices) : null

  useEffect(() => {
    if (loadingData || userSelectedMonthRef.current) return
    if (
      installments.items.length > 0 ||
      center.selectedItemCount > 0 ||
      center.selectedTotal > 0 ||
      center.selectedPaidTotal > 0
    ) {
      return
    }

    const relevantMonth =
      center.availableInvoiceMonths.find((month) => month > selectedMonth) ||
      center.availableInvoiceMonths.findLast((month) => month < selectedMonth)
    if (!relevantMonth) return

    setSelectedMonth(relevantMonth)
  }, [
    center.availableInvoiceMonths,
    center.selectedItemCount,
    center.selectedPaidTotal,
    center.selectedTotal,
    installments.items.length,
    loadingData,
    selectedMonth,
  ])

  const selectMonth = (month) => {
    userSelectedMonthRef.current = true
    setSelectedMonth(month)
    setSelectedCardId('all')
    setAuditOpen(false)
  }

  return (
    <div className="operational-page credit-cards-premium mx-auto min-w-0 w-full max-w-7xl space-y-5 pb-24 lg:pb-6">
      <div className="credit-cards-toolbar flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[--text-primary]">Faturas por cartão</h2>
          <p className="mt-1 text-sm text-[--text-tertiary]">
            Selecione um cartão para ver as compras e registrar o pagamento do mês.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCardSettingsOpen((current) => !current)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 text-xs font-bold text-[--text-primary] hover:bg-[--bg-hover]"
          aria-expanded={cardSettingsOpen}
        >
          <Settings2 size={14} />
          {cardSettingsOpen ? 'Fechar cartões' : 'Configurar cartões'}
        </button>
      </div>

      {cardSettingsOpen && (
        <section aria-label="Gerenciamento de cartões">
          <CreditCardsSettingsCard />
        </section>
      )}

      <Card className="credit-cards-period-card shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-[--brand-600]">
              Período da fatura
            </p>
            <h2 className="mt-1 text-lg font-black text-[--text-primary]">
              {center.selectedMonthLabel}
            </h2>
          </div>

          <div className="credit-cards-period flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectMonth(shiftMonthKey(selectedMonth, -1))}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[--border-default] bg-[--bg-surface] text-[--text-secondary] hover:bg-[--bg-hover]"
              aria-label="Fatura do mês anterior"
            >
              <ChevronLeft size={17} />
            </button>

            <div className="w-full min-w-0 sm:w-48">
              <MonthPicker
                value={selectedMonth}
                onChange={selectMonth}
                label="Selecionar mês da fatura"
                className="bg-[--bg-surface]"
              />
            </div>

            <button
              type="button"
              onClick={() => selectMonth(shiftMonthKey(selectedMonth, 1))}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[--border-default] bg-[--bg-surface] text-[--text-secondary] hover:bg-[--bg-hover]"
              aria-label="Fatura do próximo mês"
            >
              <ChevronRight size={17} />
            </button>

            <button
              type="button"
              onClick={() => selectMonth(monthKeyFromDate())}
              className="min-h-11 rounded-xl border border-[--brand-200] bg-[--brand-50] px-3 text-xs font-bold text-[--brand-700]"
            >
              Mês atual
            </button>
          </div>
        </div>
      </Card>

      {loadingData ? (
        <div className="credit-cards-summary-grid operational-summary-grid grid grid-cols-2 gap-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-2xl bg-[--bg-hover]" />
          ))}
        </div>
      ) : (
        <>
          <div className="credit-cards-summary-grid operational-summary-grid grid grid-cols-2 gap-2 xl:grid-cols-4">
            {[
              [
                ReceiptText,
                'Falta pagar',
                center.selectedRemainingTotal + monthInstallments.remaining,
                'Faturas e compras com data própria',
              ],
              [
                CircleDollarSign,
                'Total no cartão',
                center.selectedTotal + monthInstallments.total,
                `${itemCount} ${itemCount === 1 ? 'compra' : 'compras'} neste mês`,
              ],
              [
                CreditCard,
                'Já pago',
                center.selectedPaidTotal + monthInstallments.paid,
                'Pagamentos menos estornos',
              ],
              [
                CalendarDays,
                'Próximos meses',
                center.futureCommitmentTotal + monthInstallments.futureTotal,
                `${futureCount} ${futureCount === 1 ? 'compra ou parcela' : 'compras e parcelas'} depois deste mês`,
              ],
            ].map(([icon, label, amount, helper]) => (
              <SummaryCard
                key={label}
                icon={icon}
                label={label}
                value={formatCurrency(amount)}
                helper={helper}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {(linkageAudit.unlinked || linkageAudit.historical) > 0 && (
              <p aria-label="Diagnóstico dos cartões" className="text-xs text-[--text-tertiary]">
                {diagnosticText}
              </p>
            )}
            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              className="min-h-11 rounded-xl border border-[--border-default] px-3 text-xs font-bold text-[--text-secondary]"
            >
              Auditar valores
            </button>
          </div>

          {auditOpen && !loadingData && (
            <section
              aria-label="Resultado da auditoria financeira"
              className="rounded-xl border border-[--border-default] bg-[--bg-surface] p-3"
            >
              <p role="status" className="text-xs font-bold text-[--text-primary]">
                Conferência interna · {selectedMonth} ·{' '}
                {auditResult.total
                  ? `Conferidas: ${auditResult.checked} · Divergentes: ${auditResult.divergent} · Inconclusivas: ${auditResult.inconclusive}`
                  : 'Nenhuma fatura com movimentação para conferir'}
              </p>
              <p className="mt-2 text-xs text-[--text-secondary]">
                {linkageAudit.saved} vínculos salvos · Compras sem cartão salvo:{' '}
                {linkageAudit.unlinked} · Sugestões: {center.reconciledPurchaseCount} · Históricos:{' '}
                {linkageAudit.historical}
              </p>
              <p className="mt-2 text-xs text-[--text-tertiary]">
                Cálculo sobre dados carregados nesta sessão, não é conciliação bancária. Nenhum
                lançamento é corrigido automaticamente; confira seu extrato.
              </p>
              <button
                type="button"
                onClick={() => setAuditOpen(false)}
                className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-bold"
              >
                Concluir conferência
              </button>
            </section>
          )}

          {center.reconciledPurchaseCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[--info-border] bg-[--info-bg] p-3 text-xs text-[--info-text]">
              <p>
                {center.reconciledPurchaseCount} compra
                {center.reconciledPurchaseCount === 1 ? '' : 's'} antiga
                {center.reconciledPurchaseCount === 1 ? '' : 's'} com possível correspondência por
                nome ou final do cartão. A associação ainda não está salva.
              </p>
              <button
                type="button"
                onClick={() => setReconciliationOpen(true)}
                className="font-bold underline-offset-2 hover:underline"
              >
                Conferir
              </button>
            </div>
          )}

          {(unlinkedPurchases.length > 0 || hasReversible) && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[--warning-border] bg-[--warning-bg] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-black text-[--text-primary]">Compras a conciliar</p>
                <p className="mt-1 text-xs leading-relaxed text-[--text-secondary]">
                  {unlinkedPurchases.length} compra(s) sem vínculo salvo,{' '}
                  {formatCurrency(unlinkedTotal)} no histórico. Escolha o cartão de cada compra e
                  confira a fatura antes de confirmar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReconciliationOpen(true)}
                className="min-h-11 rounded-xl bg-[--brand-600] px-4 text-xs font-bold text-[--on-primary]"
              >
                Conciliar compras
              </button>
            </div>
          )}

          {(installments.items.length > 0 || installments.futureCount > 0) && (
            <CardInstallmentsSection
              summary={installments}
              monthLabel={center.selectedMonthLabel.toLowerCase()}
            />
          )}

          <div
            className={`credit-cards-premium__grid grid min-w-0 items-start gap-4 ${visibleTransactions.length > 2 ? 'xl:grid-cols-[minmax(0,0.88fr)_minmax(380px,1.12fr)]' : 'xl:grid-cols-1'}`}
          >
            <div className="space-y-4">
              <Card className="shadow-sm">
                <h2 className="text-sm font-black text-[--text-primary]">Próximos compromissos</h2>

                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-3 2xl:grid-cols-6">
                  {forecast.map((item) => {
                    const height = Math.max(8, Math.round((item.total / forecastMax) * 62))

                    return (
                      <button
                        key={item.month}
                        type="button"
                        onClick={() => {
                          selectMonth(item.month)
                        }}
                        aria-pressed={item.month === selectedMonth}
                        className="flex min-h-28 flex-col items-center justify-end rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-2 text-center hover:border-[--brand-300] aria-pressed:border-[--brand-500] aria-pressed:bg-[--brand-50]"
                      >
                        <span
                          className="w-5 rounded-t-lg bg-gradient-to-t from-[--brand-600] to-[--brand-300]"
                          style={{ height }}
                        />
                        <span className="mt-2 truncate text-xs font-bold text-[--text-secondary]">
                          {item.label.split(' de ')[0]}
                        </span>
                        <span className="mt-0.5 text-xs font-black text-[--text-primary]">
                          {formatCurrency(item.total, { compact: true })}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </Card>

              <div className="space-y-3">
                {visibleInvoices.length === 0 ? (
                  <Card className="border-dashed text-center shadow-sm">
                    <CreditCard size={28} className="mx-auto text-[--text-tertiary]" />
                    <p className="mt-2 text-sm font-black text-[--text-primary]">
                      Nenhum cartão cadastrado
                    </p>
                    <p className="mt-1 text-xs text-[--text-tertiary]">
                      Cadastre fechamento e vencimento em Meus cartões.
                    </p>
                  </Card>
                ) : (
                  visibleInvoices.map((invoice) => (
                    <InvoiceCard
                      key={invoice.card.id}
                      invoice={invoice}
                      installments={summarizeCardInstallments(
                        transactions,
                        selectedMonth,
                        invoice.card.id,
                      )}
                      selected={selectedCardId === invoice.card.id}
                      onSelect={() =>
                        setSelectedCardId((current) =>
                          current === invoice.card.id ? 'all' : invoice.card.id,
                        )
                      }
                    />
                  ))
                )}
              </div>
            </div>

            <Card className="overflow-hidden shadow-sm" padding={false}>
              <div className="border-b border-[--border-subtle] bg-gradient-to-r from-[--brand-50] to-[--bg-surface] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-black text-[--text-primary]">
                      Lançamentos da fatura
                    </h2>
                    <p className="mt-1 text-xs text-[--text-tertiary]">
                      {selectedCardId === 'all' ? 'Todos os cartões' : selectedInvoice?.card.name}
                    </p>
                  </div>

                  {selectedInvoice && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setManagingCardId(selectedInvoice.card.id)}
                        className="min-h-10 rounded-xl bg-[--brand-600] px-3 text-xs font-black text-[--on-primary]"
                      >
                        {selectedInvoice.lifecycle.remainingAmount > 0
                          ? 'Registrar pagamento'
                          : 'Ver pagamentos'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCardId('all')}
                        className="min-h-10 rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 text-xs font-bold text-[--text-secondary]"
                      >
                        Mostrar todos
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="max-h-[620px] overflow-y-auto p-4">
                {visibleTransactions.length === 0 ? (
                  <div className="py-12 text-center">
                    <ReceiptText size={30} className="mx-auto text-[--text-tertiary]" />
                    <p className="mt-3 text-sm font-black text-[--text-primary]">
                      {installments.items.length > 0
                        ? 'As compras deste mês estão em Parcelas'
                        : 'Nenhuma compra nesta fatura'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
                      Navegue entre faturas ou revise compras sem cartão nas Transações.
                    </p>
                  </div>
                ) : (
                  visibleTransactions.map((transaction, index) => (
                    <TransactionRow
                      key={transaction.id || `${transaction.cardId}-${transaction.date}-${index}`}
                      transaction={transaction}
                    />
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      {reconciliationOpen && (
        <React.Suspense
          fallback={
            <p role="status" className="text-xs">
              Abrindo conciliação…
            </p>
          }
        >
          <CardReconciliationModal isOpen onClose={() => setReconciliationOpen(false)} />
        </React.Suspense>
      )}

      <InvoiceLifecycleModal
        isOpen={Boolean(managingCardId)}
        invoice={managedInvoice}
        invoiceMonth={selectedMonth}
        onCreateEvent={createInvoiceEvent}
        onClose={() => setManagingCardId(null)}
      />
    </div>
  )
}

export default function CreditCardsDashboard({ initialMonth, initialCardId, manageCards = false }) {
  return (
    <PremiumGate
      feature="Cartões e faturas"
      description="Faturas, parcelas e prazos."
      benefits={['Faturas', 'Pagamentos', 'Parcelas', 'Histórico']}
    >
      <CreditCardsCenterContent
        initialMonth={initialMonth}
        initialCardId={initialCardId}
        manageCards={manageCards}
      />
    </PremiumGate>
  )
}
