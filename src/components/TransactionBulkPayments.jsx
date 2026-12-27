import React from 'react'
import clsx from 'clsx'
import { PAYMENT_BATCH_LIMIT, PAYMENT_STATUS } from '../domain/paymentControl'

// Fica depois da lista; com itens marcados ou algo a desfazer, acompanha a rolagem.
export default function TransactionBulkPayments({
  candidateCount,
  selectedCount,
  reviewingLegacy,
  canUndo,
  disabled,
  onSelect,
  onMark,
  onUndo,
  onClear,
}) {
  if (!candidateCount && !canUndo) return null
  return (
    <div
      className={clsx(
        'glass-bar rounded-2xl px-3 py-2',
        (selectedCount > 0 || canUndo) &&
          'sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-30 lg:bottom-4',
        !selectedCount && canUndo && 'mr-[4.5rem] lg:mr-0',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-[--text-secondary]">Marcar várias como pagas</p>

        <div className="flex flex-wrap gap-2">
          {candidateCount > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onSelect}
              className="min-h-10 rounded-xl border border-[--border-default] px-3 text-xs font-semibold text-[--text-secondary] hover:border-[--brand-500] disabled:opacity-50"
            >
              {candidateCount > PAYMENT_BATCH_LIMIT
                ? `Selecionar ${PAYMENT_BATCH_LIMIT} de ${candidateCount}`
                : `Selecionar ${candidateCount}`}
            </button>
          )}

          {canUndo && (
            <button
              type="button"
              disabled={disabled}
              onClick={onUndo}
              className="min-h-10 rounded-xl border border-[--warning-border] bg-[--warning-bg] px-3 text-xs font-bold text-[--warning-text] disabled:opacity-50"
            >
              Desfazer última ação
            </button>
          )}
        </div>
      </div>

      {reviewingLegacy && candidateCount > 0 && (
        <p className="mt-2 rounded-xl bg-[--warning-bg] px-3 py-2 text-xs text-[--warning-text]">
          Revisão de legado: nada é convertido automaticamente. Selecione somente os itens que você
          confirmou.
        </p>
      )}

      {selectedCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[--border-subtle] pt-3">
          <span className="text-xs font-bold text-[--text-primary]">
            {selectedCount} {selectedCount === 1 ? 'selecionada' : 'selecionadas'}
          </span>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onMark(PAYMENT_STATUS.PAID)}
            className="min-h-10 rounded-xl border border-[--success-border] bg-[--success-bg] px-3 text-xs font-bold text-[--success-text] disabled:opacity-50"
          >
            Marcar como pagas
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onMark(PAYMENT_STATUS.PENDING)}
            className="min-h-10 rounded-xl border border-[--warning-border] bg-[--warning-bg] px-3 text-xs font-bold text-[--warning-text] disabled:opacity-50"
          >
            Marcar como pendentes
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={onClear}
            className="min-h-10 px-2 text-xs text-[--text-tertiary] hover:text-[--text-primary]"
          >
            Limpar seleção
          </button>
        </div>
      )}
    </div>
  )
}
