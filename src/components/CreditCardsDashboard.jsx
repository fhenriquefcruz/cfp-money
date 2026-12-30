import React, { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Plus, Settings2 } from 'lucide-react'
import { useCreditCards, useInvoiceEvents, useTransactions } from '../contexts/AppContext'
import { buildCreditCardCenter, monthKeyFromDate, shiftMonthKey } from '../domain/creditCardCenter'
import { summarizeCardLinks } from '../domain/cardLinkageSummary'
import { auditLoadedCardInvoices } from '../domain/cardInvoiceReadOnlyAudit'
import { summarizeCardInstallments } from '../domain/cardInstallments'
import { buildInvoiceBlocks } from '../domain/invoiceBlocks'
import { chosenCardId, orderWallet } from '../domain/cardWallet'
import { localTodayIso } from '../domain/investmentDates'
import { formatCurrency, formatDate } from '../utils'
import { Button, Card } from './ui'
import CardWallet from './CardWallet'
import CreditCardModal from './CreditCardModal'
import CreditCardDetails from './CreditCardDetails'
import InvoiceLifecycleModal from './InvoiceLifecycleModal'
import CreditCardsSettingsCard from './CreditCardsSettingsCard'
import SummarySection from './SummarySection'
import MonthPicker from './MonthPicker'

const CardReconciliationModal = React.lazy(() => import('./CardReconciliationModal'))

export default function CreditCardsDashboard({ params }) {
  const initialMonth = params.get('month')
  const initialCardId = params.get('card')
  const manageCards = params.get('manage') === 'cards'
  const { transactions, loading: transactionsLoading } = useTransactions()
  const { creditCards, editCreditCard, loading: creditCardsLoading } = useCreditCards()
  const { invoiceEvents, loading: invoiceEventsLoading, createInvoiceEvent } = useInvoiceEvents()
  const [selectedMonth, setSelectedMonth] = useState(
    /^\d{4}-\d{2}$/.test(initialMonth || '') ? initialMonth : monthKeyFromDate(),
  )
  const userSelectedMonthRef = useRef(Boolean(initialMonth))
  const requestedRef = useRef(null)
  const [frontId, setFrontId] = useState(initialCardId)
  // `undefined` fecha a janela; `null` cadastra um cartão novo.
  const [editingCard, setEditingCard] = useState(undefined)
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
  let deadline = next?.dueDate && `Próximo pagamento: ${formatDate(next.dueDate)}, ${nextName}`
  if (next?.dueDate && next.dueDate < today)
    deadline = `Confira se já pagou: ${formatDate(next.dueDate)}, ${nextName}`
  if (lateBlocks.length === 1) {
    deadline = `${formatCurrency(lateTotal)} em atraso, ${lateName}`
  } else if (lateBlocks.length > 1) {
    deadline = `${formatCurrency(lateTotal)} em atraso em ${lateBlocks.length} cartões`
  }

  const wallet = orderWallet(blocks, creditCards)
  const front = wallet.find((block) => block.id === frontId) || wallet[0]
  const mainId = chosenCardId(creditCards)
  const savedCard = creditCards.find((card) => card.id === front?.id)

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

  // Quem chega por um atalho ("abrir fatura", "configurar cartões") cai direto no que pediu.
  useEffect(() => {
    if (!loadingData) requestedRef.current?.scrollIntoView({ block: 'center' })
  }, [loadingData])

  const selectMonth = (month) => {
    userSelectedMonthRef.current = true
    setSelectedMonth(month)
    setAuditOpen(false)
  }

  return (
    <div className="operational-page credit-cards-premium min-w-0 w-full space-y-3 pb-24 lg:pb-6">
      <Card className="lg:flex lg:items-center lg:gap-8">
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
          <div className="mt-4 h-20 flex-1 animate-pulse rounded-2xl bg-[--bg-hover] lg:mt-0" />
        ) : (
          <div className="credit-cards-summary-grid mt-4 min-w-0 flex-1 lg:mt-0 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[--text-tertiary]">Falta pagar</p>
              <p className="mt-0.5 text-2xl font-black tabular-nums text-[--text-primary] [overflow-wrap:anywhere]">
                {formatCurrency(remaining)}
              </p>
            </div>
            <div className="min-w-0 lg:text-right">
              {deadline && (
                <p
                  className={`mt-1 text-xs font-semibold [overflow-wrap:anywhere] ${lateTotal > 0 ? 'text-[--danger-text]' : 'text-[--text-secondary]'}`}
                >
                  {deadline}
                </p>
              )}
              {(total > 0 || paid > 0) && (
                <p className="mt-1 text-xs text-[--text-tertiary]">
                  Já pagou {formatCurrency(paid)} de {formatCurrency(total)}
                </p>
              )}
            </div>
          </div>
        )}
      </Card>

      {!loadingData && (
        <>
          <div className="credit-cards-premium__grid grid min-w-0 gap-3 lg:grid-cols-[400px_minmax(0,1fr)]">
            <div className={front ? 'min-w-0' : 'lg:col-span-2'}>
              <CardWallet
                blocks={wallet}
                selectedId={front?.id}
                mainId={mainId}
                onSelect={setFrontId}
              />
              {front ? (
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="mx-auto mt-2 flex min-h-11 w-full max-w-[400px] items-center justify-center gap-2 rounded-xl text-sm font-bold text-[--text-brand] hover:bg-[--bg-hover]"
                >
                  <Plus size={18} aria-hidden="true" />
                  Cadastrar cartão
                </button>
              ) : (
                <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-[18px] border-2 border-dashed border-[--border-field] p-5 text-center">
                  <p className="text-sm text-[--text-secondary]">
                    Cadastre um cartão ou lance uma compra no crédito.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus size={16} aria-hidden="true" />}
                    onClick={() => setEditingCard(null)}
                  >
                    Cadastrar cartão
                  </Button>
                </div>
              )}
            </div>

            {front && (
              <div
                ref={initialCardId && !manageCards ? requestedRef : undefined}
                className="min-w-0"
              >
                <CreditCardDetails
                  key={front.id}
                  block={front}
                  today={today}
                  saved={Boolean(savedCard)}
                  canBeMain={Boolean(
                    savedCard && savedCard.active !== false && savedCard.id !== mainId,
                  )}
                  onMain={() => editCreditCard(savedCard.id, { defaultAt: Date.now() })}
                  onEdit={() => setEditingCard(savedCard)}
                  onManage={setManagingCardId}
                />
              </div>
            )}
          </div>

          {unlinkedCount > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 px-1 text-xs text-[--text-secondary]">
              <span>
                {unlinkedCount} {unlinkedCount === 1 ? 'compra antiga' : 'compras antigas'} sem
                cartão, {formatCurrency(linkage.unlinkedTotal)}.
              </span>
              <button
                type="button"
                onClick={() => setReconciliationOpen(true)}
                className="min-h-11 font-bold text-[--text-brand] hover:underline"
              >
                Conciliar compras
              </button>
            </p>
          )}

          <div className="grid min-w-0 gap-3 lg:grid-cols-[400px_minmax(0,1fr)]">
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

      <CreditCardModal
        isOpen={editingCard !== undefined}
        card={editingCard}
        onClose={() => setEditingCard(undefined)}
      />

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
