import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { Button, Input, Select } from './ui'
import { formatCurrency, formatDate } from '../utils'
import { previewCardInstallments } from '../domain/cardInstallments'

function CancelledMessage() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[--border-default] bg-[--bg-subtle] p-3.5">
      <XCircle size={17} className="mt-0.5 flex-shrink-0 text-[--text-tertiary]" />
      <div>
        <p className="text-sm font-bold text-[--text-primary]">Compra cancelada</p>
        <p className="mt-1 text-xs text-[--text-tertiary]">
          Nenhuma parcela ou transação foi criada.
        </p>
      </div>
    </div>
  )
}

function UndoneMessage() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[--border-default] bg-[--bg-subtle] p-3.5">
      <RotateCcw size={17} className="mt-0.5 flex-shrink-0 text-[--brand-600]" />
      <div>
        <p className="text-sm font-bold text-[--text-primary]">Compra desfeita</p>
        <p className="mt-1 text-xs text-[--text-tertiary]">
          Todas as transações criadas para essa compra foram removidas.
        </p>
      </div>
    </div>
  )
}

function CreatedCreditPurchase({ response, onUndo, busy }) {
  const first = response.transactions?.[0]
  const count = response.transactions?.length || 0
  const total =
    response.originalAmount ||
    response.transactions?.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0) ||
    0

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl border border-[--success-border] bg-[--success-bg] p-3.5">
        <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0 text-[--success-icon]" />
        <div>
          <p className="text-sm font-black text-[--success-text]">Compra registrada</p>
          <p className="mt-1 text-xs leading-relaxed text-[--success-text]">
            <strong>{formatCurrency(total)}</strong> no cartão
            {first?.cardName ? ` ${first.cardName.replace(/^Cartão /i, '')}` : ''}
            {count > 1 ? ` em ${count} parcelas` : ''}. Primeiro pagamento em{' '}
            {formatDate(first?.dueDate || first?.date)}.
          </p>
        </div>
      </div>

      <Button
        variant="secondary"
        size="sm"
        icon={<RotateCcw size={14} />}
        loading={busy}
        onClick={() => onUndo(response.transactionIds)}
      >
        Desfazer compra inteira
      </Button>
    </div>
  )
}

export default function MoneyCreditTransactionAction({
  response,
  categories,
  creditCards,
  onConfirm,
  onCancel,
  onUndo,
  busy = false,
}) {
  const [draft, setDraft] = useState(response.draft || null)

  useEffect(() => {
    setDraft(response.draft || null)
  }, [response])

  if (response.type === 'credit_transaction_created') {
    return <CreatedCreditPurchase response={response} onUndo={onUndo} busy={busy} />
  }

  if (response.type === 'credit_transaction_cancelled') {
    return <CancelledMessage />
  }

  if (response.type === 'credit_transaction_undone') {
    return <UndoneMessage />
  }

  if (response.type === 'credit_transaction_error') {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-[--danger-border] bg-[--danger-bg] p-3.5">
        <AlertTriangle size={17} className="mt-0.5 flex-shrink-0 text-[--danger-icon]" />
        <div>
          <p className="text-sm font-bold text-[--danger-text]">
            Não foi possível registrar a compra
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[--danger-text]">
            Nenhuma parcela foi criada. Revise o rascunho e tente novamente.
          </p>
        </div>
      </div>
    )
  }

  if (!draft) return null

  const activeCards = creditCards.filter((card) => card.active !== false)
  const eligibleCategories = categories.filter(
    (category) => category.type === 'expense' || category.type === 'both',
  )
  const selectedCard = activeCards.find((card) => card.id === draft.cardId)

  const installmentCount = Number(draft.installments)
  const card = selectedCard || (draft.firstDueDate ? { id: '', name: draft.cardName } : null)
  const preview = previewCardInstallments({
    totalAmount: Number(draft.amount),
    installments: installmentCount,
    purchaseDate: draft.purchaseDate,
    firstDueDate: draft.firstDueDate,
    card,
  })

  const update = (field, value) => {
    if (field === 'categoryId') {
      const category = eligibleCategories.find((item) => item.id === value)
      setDraft((current) => ({
        ...current,
        categoryId: value,
        categoryName: category?.name || '',
        categoryColor: category?.color || '',
        categoryIcon: category?.icon || '',
      }))
      return
    }

    if (field === 'cardId') {
      const card = activeCards.find((item) => item.id === value)
      setDraft((current) => ({
        ...current,
        cardId: value,
        cardName: card?.name || '',
        cardLast4: card?.last4 || '',
      }))
      return
    }

    setDraft((current) => ({ ...current, [field]: value }))
  }

  const isValid =
    Number(draft.amount) > 0 &&
    draft.categoryId &&
    draft.purchaseDate &&
    card &&
    (!draft.firstDueDate || draft.firstDueDate >= draft.purchaseDate) &&
    installmentCount >= 1 &&
    installmentCount <= 48

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-black text-[--text-primary]">{response.title}</p>
        <p className="mt-1 text-xs leading-relaxed text-[--text-secondary]">{response.text}</p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[--brand-200] bg-[--brand-50] p-3">
        <ShieldCheck size={15} className="mt-0.5 flex-shrink-0 text-[--brand-600]" />
        <p className="text-xs leading-relaxed text-[--brand-700]">
          Nada foi salvo ainda. A compra conta como despesa no mês em que você paga.
        </p>
      </div>

      {response.warnings?.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-2 rounded-xl border border-[--warning-border] bg-[--warning-bg] p-3"
        >
          <AlertTriangle size={15} className="mt-0.5 flex-shrink-0 text-[--warning-icon]" />
          <p className="text-xs leading-relaxed text-[--text-secondary]">{warning}</p>
        </div>
      ))}

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Valor total da compra"
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          value={draft.amount}
          onChange={(event) => update('amount', event.target.value)}
        />

        <Input
          label="Descrição"
          value={draft.description}
          onChange={(event) => update('description', event.target.value)}
          placeholder="Ex.: Mercado"
        />

        <Select
          label="Categoria"
          value={draft.categoryId}
          onChange={(event) => update('categoryId', event.target.value)}
        >
          <option value="">Selecione</option>
          {eligibleCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>

        <Input
          label="Data da compra"
          type="date"
          value={draft.purchaseDate}
          onChange={(event) => update('purchaseDate', event.target.value)}
        />

        <Input
          label={
            installmentCount > 1 ? 'Quando paga a primeira parcela?' : 'Quando você vai pagar?'
          }
          type="date"
          value={draft.firstDueDate || preview[0]?.dueDate || ''}
          onChange={(event) => update('firstDueDate', event.target.value)}
          error={
            draft.firstDueDate && draft.purchaseDate && draft.firstDueDate < draft.purchaseDate
              ? 'O pagamento não pode ser anterior à compra'
              : undefined
          }
        />

        <Select
          label="Qual cartão?"
          value={draft.cardId}
          onChange={(event) => update('cardId', event.target.value)}
        >
          <option value="">Outro cartão, sem cadastrar</option>
          {activeCards.map((card) => (
            <option key={card.id} value={card.id}>
              {card.name}
              {card.last4 ? ` •••• ${card.last4}` : ''}
            </option>
          ))}
        </Select>

        {!draft.cardId && (
          <Input
            label="De quem é o cartão? (opcional)"
            placeholder="Ex.: Cartão da Ana"
            maxLength={60}
            value={draft.cardName}
            onChange={(event) => update('cardName', event.target.value)}
          />
        )}

        <Input
          label="Número de parcelas"
          type="number"
          min="1"
          max="48"
          value={draft.installments}
          onChange={(event) => update('installments', event.target.value)}
        />
      </div>

      {preview.length > 0 && (
        <div className="rounded-2xl border border-[--brand-200] bg-[--brand-50] p-3.5">
          <div className="flex items-center gap-2">
            <ReceiptText size={15} className="text-[--brand-600]" />
            <p className="text-xs font-black text-[--brand-700]">
              {installmentCount > 1 ? 'Prévia das parcelas' : 'Quando a compra será paga'}
            </p>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {preview.slice(0, 4).map((item, index) => (
              <div key={item.dueDate} className="rounded-xl bg-white/60 p-2.5">
                {installmentCount > 1 && (
                  <p className="text-xs font-bold uppercase tracking-wide text-[--brand-600]">
                    {index + 1}/{installmentCount}
                  </p>
                )}
                <p className="mt-0.5 text-xs font-black text-[--brand-700]">
                  {formatCurrency(item.amount)}
                </p>
                <p className="mt-0.5 text-xs text-[--brand-600]">
                  Pagamento em {formatDate(item.dueDate)}
                </p>
              </div>
            ))}
          </div>

          {installmentCount > 4 && (
            <p className="mt-2 text-xs text-[--brand-600]">
              Mais {installmentCount - 4} parcela
              {installmentCount - 4 === 1 ? '' : 's'} seguirá
              {installmentCount - 4 === 1 ? '' : 'ão'} mensalmente.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-[--border-subtle] pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          size="sm"
          loading={busy}
          disabled={!isValid}
          icon={<CheckCircle2 size={14} />}
          onClick={() =>
            onConfirm({
              ...draft,
              amount: Number(draft.amount),
              installments: installmentCount,
              description: draft.description.trim() || 'Compra no cartão',
            })
          }
        >
          {installmentCount > 1 ? `Confirmar ${installmentCount} parcelas` : 'Confirmar compra'}
        </Button>
      </div>
    </div>
  )
}
