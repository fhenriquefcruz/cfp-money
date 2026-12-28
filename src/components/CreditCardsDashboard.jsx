import React, { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, CreditCard, Settings2 } from 'lucide-react'
import { useCreditCards, useInvoiceEvents, useTransactions } from '../contexts/AppContext'
import { buildCreditCardCenter, monthKeyFromDate, shiftMonthKey } from '../domain/creditCardCenter'
import { summarizeCardLinks } from '../domain/cardLinkageSummary'
import { auditLoadedCardInvoices } from '../domain/cardInvoiceReadOnlyAudit'
import { summarizeCardInstallments } from '../domain/cardInstallments'
import { buildInvoiceBlocks } from '../domain/invoiceBlocks'
import { localTodayIso } from '../domain/investmentDates'
import { formatCurrency, formatDate } from '../utils'
import { Button, Card } from './ui'
import CardInstallmentsSection from './CardInstallmentsSection'
import InvoiceLifecycleModal from './InvoiceLifecycleModal'
import CreditCardsSettingsCard from './CreditCardsSettingsCard'
import SummarySection from './SummarySection'
import MonthPicker from './MonthPicker'
import CategoryIcon from './CategoryIcon'

const CardReconciliationModal = React.lazy(() => import('./CardReconciliationModal'))

// Só os estados que mudam o que a pessoa faz; os demais ficam claros pelo valor e pela data.
const STATUS = {
  forming: 'Em formação',
  closed: 'Fechada',
  due_today: 'Vence hoje',
  partially_paid: 'Paga em parte',
  overdue: 'Vencida',
  overdue_partial: 'Vencida, paga em parte',
  overpaid: 'Com crédito',
  past_due: 'Vencimento passado',
  future: 'Futura',
}

const cardLabel = ({ name, last4 }) => `${name}${last4 ? ` •••• ${last4}` : ''}`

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
        <span className="text-[--text-tertiary]">Limite comprometido a partir deste mês</span>
        <strong className={exceeded ? 'text-[--danger-text]' : 'text-[--text-primary]'}>
          {usage}%
        </strong>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[--bg-hover]">
        <div
          className={`h-full rounded-full ${exceeded ? 'bg-[--danger-icon]' : 'bg-[--brand-500]'}`}
          style={{ width: `${Math.min(100, usage)}%` }}
        />
      </div>
      <p className="mt-1.5 text-[--text-tertiary]">
        {formatCurrency(committed)} de {formatCurrency(limit)} ·{' '}
        {exceeded
          ? `excede em ${formatCurrency(committed - limit)}`
          : `margem de ${formatCurrency(limit - committed)}`}
      </p>
    </div>
  )
}

function InvoiceBlock({ block, today, startOpen, onManage }) {
  const { invoice, installments, remaining, total, late, dueDate } = block
  const name = invoice ? cardLabel(invoice.card) : 'Outros cartões'
  const hasInvoice = Boolean(invoice && (invoice.itemCount > 0 || invoice.events.length > 0))
  const status = hasInvoice ? STATUS[invoice.status] : ''
  const canPay = Boolean(invoice && invoice.lifecycle.remainingAmount > 0)

  let summary = total > 0 ? 'Tudo pago' : 'Nada para pagar'
  if (remaining > 0) {
    let when = `vence ${formatDate(dueDate)}`
    if (late > 0) {
      when =
        late < remaining ? `${formatCurrency(late)} em atraso` : `venceu ${formatDate(dueDate)}`
    } else if (dueDate < today) when = 'confira se já pagou'
    summary = `${formatCurrency(remaining)} · ${when}`
  }

  return (
    <SummarySection
      id={`fatura-${block.id}`}
      icon={CreditCard}
      title={status ? `${name} · ${status}` : name}
      summary={summary}
      tone={late > 0 ? 'danger' : undefined}
      startOpen={startOpen}
      action={
        canPay && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button variant="primary" size="sm" onClick={() => onManage(invoice.card.id)}>
              Registrar pagamento<span className="sr-only"> de {name}</span>
            </Button>
            {installments.remaining > 0 && (
              <p className="text-xs text-[--text-secondary]">
                Fatura {formatCurrency(invoice.lifecycle.remainingAmount)} · compras com data
                própria {formatCurrency(installments.remaining)}
              </p>
            )}
          </div>
        )
      }
    >
      <div className="space-y-4">
        {invoice && (
          <dl className="space-y-1.5 text-xs">
            {hasInvoice && (
              <>
                <Fact label="Total da fatura">{formatCurrency(invoice.total)}</Fact>
                <Fact label="Já pago">{formatCurrency(invoice.lifecycle.paidAmount)}</Fact>
                <Fact label="Fecha">{formatDate(invoice.dates.closingDate)}</Fact>
                <Fact label="Vence">{formatDate(invoice.dates.dueDate)}</Fact>
              </>
            )}
            {invoice.futureCommitmentTotal > 0 && (
              <Fact label="Depois deste mês">{formatCurrency(invoice.futureCommitmentTotal)}</Fact>
            )}
            <Fact label="Histórico do cartão">{formatCurrency(invoice.allTime)}</Fact>
          </dl>
        )}

        {invoice && <LimitUsage invoice={invoice} installments={installments} />}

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

        {(installments.items.length > 0 || installments.futureCount > 0) && (
          <CardInstallmentsSection summary={installments} cardName={name} isOther={!invoice} />
        )}

        {invoice?.card.historicalOnly && (
          <p className="text-xs text-[--warning-text]">Cartão removido; histórico preservado.</p>
        )}

        {invoice && !canPay && (
          <Button variant="secondary" size="sm" onClick={() => onManage(invoice.card.id)}>
            Ver pagamentos<span className="sr-only"> de {name}</span>
          </Button>
        )}
      </div>
    </SummarySection>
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
          {transaction.categoryName || 'Sem categoria'} · compra em {formatDate(purchaseDate)}
        </p>
      </div>

      <p className="max-w-[45%] shrink-0 text-right text-xs font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
        {formatCurrency(transaction.amount)}
      </p>
    </div>
  )
}

export default function CreditCardsDashboard({ params }) {
  const initialMonth = params.get('month')
  const initialCardId = params.get('card')
  const manageCards = params.get('manage') === 'cards'
  const { transactions, loading: transactionsLoading } = useTransactions()
  const { creditCards, loading: creditCardsLoading } = useCreditCards()
  const { invoiceEvents, loading: invoiceEventsLoading, createInvoiceEvent } = useInvoiceEvents()
  const [selectedMonth, setSelectedMonth] = useState(
    /^\d{4}-\d{2}$/.test(initialMonth || '') ? initialMonth : monthKeyFromDate(),
  )
  const userSelectedMonthRef = useRef(Boolean(initialMonth))
  const requestedRef = useRef(null)
  const [managingCardId, setManagingCardId] = useState(null)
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
  const linkage = useMemo(
    () => summarizeCardLinks({ transactions, creditCards }),
    [transactions, creditCards],
  )
  const installments = useMemo(
    () => summarizeCardInstallments(transactions, selectedMonth),
    [transactions, selectedMonth],
  )
  const today = localTodayIso()
  const blocks = useMemo(
    () =>
      buildInvoiceBlocks({ invoices: center.invoices, transactions, month: selectedMonth, today }),
    [center.invoices, transactions, selectedMonth, today],
  )

  const remaining = center.selectedRemainingTotal + installments.remaining
  const total = center.selectedTotal + installments.total
  const paid = center.selectedPaidTotal + installments.paid
  const [next] = blocks
  const lateBlocks = blocks.filter((block) => block.late > 0)
  const lateTotal = lateBlocks.reduce((sum, block) => sum + block.late, 0)
  const nextName = next?.invoice?.card.name || 'outros cartões'
  const lateName = lateBlocks[0]?.invoice?.card.name || 'outros cartões'
  let deadline = next?.dueDate && `Próximo vencimento: ${formatDate(next.dueDate)}, ${nextName}`
  if (next?.dueDate < today)
    deadline = `Confira se já pagou: ${formatDate(next.dueDate)}, ${nextName}`
  if (lateBlocks.length === 1) {
    deadline = `${formatCurrency(lateTotal)} em atraso, ${lateName}`
  } else if (lateBlocks.length > 1) {
    deadline = `${formatCurrency(lateTotal)} em atraso em ${lateBlocks.length} cartões`
  }

  const futureTotal = center.futureCommitmentTotal + installments.futureTotal
  const futureCount = center.futureCommitmentCount + installments.futureCount
  const forecast = center.forecast.map((item) => ({
    ...item,
    total: item.total + installments.totalFor(item.month),
  }))
  const forecastMax = Math.max(1, ...forecast.map((item) => item.total))

  const unlinkedCount = linkage.unlinkedPurchases.length
  const canReconcile =
    unlinkedCount > 0 || transactions.some((item) => item.cardReconciliation?.version === 1)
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

  // Quem chega por um atalho ("abrir fatura", "configurar cartões") cai direto no bloco pedido.
  useEffect(() => {
    if (!loadingData) requestedRef.current?.scrollIntoView({ block: 'center' })
  }, [loadingData])

  const selectMonth = (month) => {
    userSelectedMonthRef.current = true
    setSelectedMonth(month)
    setAuditOpen(false)
  }

  return (
    <div className="operational-page credit-cards-premium mx-auto min-w-0 w-full max-w-7xl space-y-3 pb-24 lg:pb-6">
      <Card>
        <div className="credit-cards-period flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => selectMonth(shiftMonthKey(selectedMonth, -1))}
            className="budget-month-nav-button shrink-0"
            aria-label="Fatura do mês anterior"
          >
            ‹
          </button>
          <div className="min-w-28 flex-1 sm:max-w-48">
            <MonthPicker
              value={selectedMonth}
              onChange={selectMonth}
              label="Selecionar mês da fatura"
            />
          </div>
          <button
            type="button"
            onClick={() => selectMonth(shiftMonthKey(selectedMonth, 1))}
            className="budget-month-nav-button shrink-0"
            aria-label="Fatura do próximo mês"
          >
            ›
          </button>
          {selectedMonth !== monthKeyFromDate() && (
            <button
              type="button"
              onClick={() => selectMonth(monthKeyFromDate())}
              className="min-h-11 shrink-0 rounded-xl px-2 text-xs font-bold text-[--text-brand] hover:bg-[--brand-50]"
            >
              Mês atual
            </button>
          )}
        </div>

        {loadingData ? (
          <div className="mt-4 h-20 animate-pulse rounded-2xl bg-[--bg-hover]" />
        ) : (
          <div className="credit-cards-summary-grid mt-4">
            <p className="text-xs font-semibold text-[--text-tertiary]">Falta pagar</p>
            <p className="mt-0.5 text-2xl font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
              {formatCurrency(remaining)}
            </p>
            {deadline && (
              <p
                className={`mt-1 text-xs font-semibold [overflow-wrap:anywhere] ${lateTotal > 0 ? 'text-[--danger-text]' : 'text-[--text-secondary]'}`}
              >
                {deadline}
              </p>
            )}
            {(total > 0 || paid > 0) && (
              <p className="mt-1 text-xs text-[--text-tertiary]">
                Total {formatCurrency(total)} · Já pago {formatCurrency(paid)}
              </p>
            )}
          </div>
        )}
      </Card>

      {!loadingData && (
        <>
          {unlinkedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[--warning-border] bg-[--warning-bg] px-4 py-2">
              <p className="min-w-0 flex-1 basis-48 text-xs text-[--warning-text]">
                <strong>
                  {unlinkedCount} {unlinkedCount === 1 ? 'compra antiga' : 'compras antigas'} sem
                  cartão
                </strong>
                , {formatCurrency(linkage.unlinkedTotal)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => setReconciliationOpen(true)}>
                Conciliar compras
              </Button>
            </div>
          )}

          <div className="credit-cards-premium__grid grid min-w-0 gap-3 lg:grid-cols-2 lg:[&>:last-child:nth-child(odd)]:col-span-full">
            {blocks.length === 0 && (
              <Card>
                <p className="text-sm font-black text-[--text-primary]">
                  Nenhuma compra no cartão em {center.selectedMonthLabel.toLowerCase()}
                </p>
                <p className="mt-1 text-xs text-[--text-tertiary]">
                  Ao lançar uma despesa, escolha Cartão de crédito e o dia em que vai pagar.
                </p>
              </Card>
            )}
            {blocks.map((block) => {
              const requested = !manageCards && block.id === initialCardId
              return (
                <div key={block.id} ref={requested ? requestedRef : undefined} className="min-w-0">
                  <InvoiceBlock block={block} startOpen={requested} onManage={setManagingCardId} />
                </div>
              )
            })}
          </div>

          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            <SummarySection
              id="faturas-proximos-meses"
              icon={CalendarDays}
              title="Próximos meses"
              summary={
                futureTotal > 0
                  ? `${formatCurrency(futureTotal)} em ${futureCount} ${futureCount === 1 ? 'compra ou parcela' : 'compras e parcelas'}`
                  : `Nada depois de ${center.selectedMonthLabel.toLowerCase()}`
              }
              startClosed
              help="Toque em um mês para ver as faturas dele."
            >
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3">
                {forecast.map((item) => (
                  <button
                    key={item.month}
                    type="button"
                    onClick={() => selectMonth(item.month)}
                    aria-pressed={item.month === selectedMonth}
                    className="flex min-h-28 min-w-0 flex-col items-center justify-end rounded-2xl border border-[--border-subtle] bg-[--bg-subtle] p-2 text-center hover:border-[--brand-300] aria-pressed:border-[--brand-500] aria-pressed:bg-[--brand-50]"
                  >
                    <span
                      className="w-5 rounded-t-lg bg-gradient-to-t from-[--brand-600] to-[--brand-300]"
                      style={{ height: Math.max(8, Math.round((item.total / forecastMax) * 62)) }}
                    />
                    <span className="mt-2 max-w-full truncate text-xs font-bold text-[--text-secondary]">
                      {item.label.split(' de ')[0]}
                    </span>
                    <span className="mt-0.5 text-xs font-black text-[--text-primary]">
                      {formatCurrency(item.total, { compact: true })}
                    </span>
                  </button>
                ))}
              </div>
            </SummarySection>

            <div ref={manageCards ? requestedRef : undefined} className="min-w-0">
              <SummarySection
                id="faturas-cartoes"
                icon={Settings2}
                title="Cartões e conferência"
                summary={
                  creditCards.length > 0
                    ? `${creditCards.length} ${creditCards.length === 1 ? 'cartão cadastrado' : 'cartões cadastrados'}`
                    : 'Nenhum cartão cadastrado'
                }
                startClosed
                startOpen={manageCards}
              >
                <section aria-label="Gerenciamento de cartões">
                  <CreditCardsSettingsCard />
                </section>

                <div className="mt-4 border-t border-[--border-subtle] pt-4">
                  {(linkage.unlinked > 0 || linkage.historical > 0) && (
                    <p
                      aria-label="Diagnóstico dos cartões"
                      className="mb-2 text-xs text-[--text-tertiary]"
                    >
                      {linkage.saved} vínculos ({linkage.historical} históricos) ·{' '}
                      {linkage.unlinked} sem cartão
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setAuditOpen(true)}>
                      Auditar valores
                    </Button>
                    {canReconcile && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setReconciliationOpen(true)}
                      >
                        Rever conciliação
                      </Button>
                    )}
                  </div>
                </div>

                {auditResult && (
                  <section
                    aria-label="Resultado da auditoria financeira"
                    className="mt-3 rounded-xl border border-[--border-default] p-3"
                  >
                    <p role="status" className="text-xs font-bold text-[--text-primary]">
                      Conferência interna · {selectedMonth} ·{' '}
                      {auditResult.total
                        ? `Conferidas: ${auditResult.checked} · Divergentes: ${auditResult.divergent} · Inconclusivas: ${auditResult.inconclusive}`
                        : 'Nenhuma fatura com movimentação para conferir'}
                    </p>
                    <p className="mt-2 text-xs text-[--text-secondary]">
                      {linkage.saved} vínculos salvos · Compras sem cartão salvo: {linkage.unlinked}{' '}
                      · Sugestões: {center.reconciledPurchaseCount} · Históricos:{' '}
                      {linkage.historical}
                    </p>
                    <p className="mt-2 text-xs text-[--text-tertiary]">
                      Cálculo sobre dados carregados nesta sessão, não é conciliação bancária.
                      Nenhum lançamento é corrigido automaticamente; confira seu extrato.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-2"
                      onClick={() => setAuditOpen(false)}
                    >
                      Concluir conferência
                    </Button>
                  </section>
                )}
              </SummarySection>
            </div>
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
