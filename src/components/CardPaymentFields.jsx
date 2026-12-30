import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, CreditCard, Layers } from 'lucide-react'
import { useCreditCards } from '../contexts/AppContext'
import { paymentDay } from '../domain/creditCards'
import { maskCurrency, parseCurrency } from '../domain/currencyMask'
import { formatTransactionIsoDate } from '../domain/transactionDates'
import CardInstallmentsEditor from './CardInstallmentsEditor'
import CreditCardForm from './CreditCardForm'
import { SAVE_ERROR } from './CreditCardModal'
import { Input } from './ui'

// Compra no cartão: primeiro o dia em que a pessoa paga; o cadastro do cartão é opcional.
export default function CardPaymentFields({
  form,
  update,
  errors,
  cards,
  cardsLoading,
  selectedCard,
  paymentDate,
  installments,
  isEditing,
  keepsUnlinked,
  staysInInvoice,
  onCardCreated,
  onDraft,
  onInstallmentChange,
}) {
  const { createCreditCard } = useCreditCards()
  const [quickCardOpen, setQuickCardOpen] = useState(false)
  const wasOpenRef = useRef(false)
  const choiceRef = useRef(null)
  const [saving, setSaving] = useState(false)
  const [cardError, setCardError] = useState('')

  // Com o cadastro aberto, a compra espera; ao fechar, o foco volta para a escolha do cartão.
  useEffect(() => {
    onDraft(quickCardOpen)
    if (wasOpenRef.current && !quickCardOpen) {
      choiceRef.current?.querySelector('select, button')?.focus()
    }
    wasOpenRef.current = quickCardOpen
    return () => onDraft(false)
  }, [quickCardOpen, onDraft])

  const saveCard = async (card) => {
    setSaving(true)
    setCardError('')
    try {
      onCardCreated(await createCreditCard(card))
      setQuickCardOpen(false)
    } catch {
      setCardError(SAVE_ERROR)
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="p-3 rounded-xl bg-[--brand-50] border border-[--brand-200] space-y-3">
        <div className="flex items-center gap-2">
          <CreditCard size={13} className="text-[--brand-600]" />
          <span className="text-xs font-bold text-[--brand-700]">Cartão de Crédito</span>
        </div>
        <div>
          <Input
            label={
              form.isInstallment ? 'Quando paga a primeira parcela?' : 'Quando você vai pagar?'
            }
            type="date"
            value={paymentDate}
            onChange={update('dueDate')}
            icon={<Calendar size={15} />}
            error={errors.dueDate}
          />
          <p className="mt-1 text-xs leading-relaxed text-[--text-tertiary]">
            {keepsUnlinked && !form.dueDate
              ? 'Sem esta data, a compra continua no mês em que foi feita.'
              : 'A compra entra no mês deste pagamento.'}
            {paymentDay(selectedCard) > 0 &&
              !form.dueDate &&
              ` Você costuma pagar o ${selectedCard.name} neste dia.`}
          </p>
        </div>

        <div ref={choiceRef} className="space-y-3">
          {cards.length > 0 && !quickCardOpen && (
            <div>
              <label
                htmlFor="transaction-credit-card"
                className="mb-1.5 block text-sm font-medium text-[--text-secondary]"
              >
                Qual cartão?
              </label>
              <select
                id="transaction-credit-card"
                value={form.cardId}
                onChange={update('cardId')}
                className="w-full rounded-xl border border-[--border-default] bg-[--bg-surface] px-3 py-3 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]"
              >
                <option value="">Outro cartão, sem cadastrar</option>
                {cards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name}
                    {card.last4 ? ` •••• ${card.last4}` : ''}
                    {card.active === false ? ' (inativo)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          {cardsLoading && <p className="text-xs text-[--text-tertiary]">Carregando cartões…</p>}
          {!form.cardId && !quickCardOpen && (
            <Input
              label="De quem é o cartão? (opcional)"
              placeholder="Ex.: Cartão da Ana"
              maxLength={60}
              value={form.cardName}
              onChange={update('cardName')}
            />
          )}
          {!cardsLoading && !quickCardOpen && (
            <button
              type="button"
              onClick={() => setQuickCardOpen(true)}
              className="min-h-11 text-left text-xs font-bold text-[--brand-700] underline-offset-2 hover:underline"
            >
              Cadastrar um cartão meu
            </button>
          )}
        </div>
        {quickCardOpen && (
          <section
            aria-label="Cadastrar cartão durante a transação"
            className="rounded-xl border border-[--brand-200] bg-[--bg-surface] p-3"
          >
            <CreditCardForm
              onSave={saveCard}
              onCancel={() => setQuickCardOpen(false)}
              saving={saving}
              error={cardError}
              submitLabel="Salvar e usar cartão"
            />
          </section>
        )}

        {installments.length > 0 && (
          <p className="text-xs leading-relaxed text-[--text-secondary]">
            {staysInInvoice
              ? 'Esta compra continua na fatura em que já estava.'
              : `Compra em ${formatTransactionIsoDate(form.date)}, com ${
                  form.isInstallment ? 'primeiro pagamento' : 'pagamento'
                } em ${formatTransactionIsoDate(installments[0].dueDate)}. ${
                  form.isInstallment ? 'Cada parcela conta' : 'Conta'
                } como despesa no mês da data de pagamento.`}
          </p>
        )}
        {!isEditing && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isInstallment}
              onChange={(e) => update('isInstallment')(e.target.checked)}
              className="w-4 h-4 rounded accent-[--brand-600]"
            />
            <Layers size={13} className="text-[--brand-500]" />
            <span className="text-sm font-medium text-[--brand-700]">Parcelado</span>
          </label>
        )}
        <AnimatePresence>
          {form.isInstallment && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden space-y-2"
            >
              <Input
                label="Número de parcelas"
                type="number"
                min="2"
                max="48"
                placeholder="Ex: 12"
                value={form.installments}
                onChange={update('installments')}
                error={errors.installments}
              />
              <CardInstallmentsEditor
                items={installments}
                total={parseCurrency(form.amount)}
                maskAmount={(amount) => maskCurrency(String(Math.round(amount * 100)))}
                onChange={onInstallmentChange}
                error={errors.installmentItems}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}
