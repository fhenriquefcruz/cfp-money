import React from 'react'
import clsx from 'clsx'
import { PAYMENT_BATCH_LIMIT, PAYMENT_STATUS } from '../domain/paymentControl'

const BUTTON = 'min-h-11 rounded-xl border px-3 text-xs font-bold disabled:opacity-50'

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
  if (!candidateCount && !canUndo && !selectedCount) return null
  const selecting = selectedCount > 0

  return (
    <div
      className={clsx(
        'rounded-2xl px-3 py-2',
        selecting || canUndo
          ? 'glass-sheet sticky bottom-1 z-30 border border-[--border-default] lg:bottom-0'
          : 'aurora-card',
        !selecting && canUndo && 'mr-[4.5rem] lg:mr-0',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="text-xs font-bold text-[--text-secondary]">
          {selecting
            ? `${selectedCount} ${selectedCount === 1 ? 'selecionada' : 'selecionadas'}`
            : 'Marcar várias como pagas'}
        </p>
        <div className="flex flex-wrap gap-2">
          {selecting ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onClear}
              className="min-h-11 px-2 text-xs text-[--text-tertiary] hover:text-[--text-primary]"
            >
              Limpar seleção
            </button>
          ) : (
            candidateCount > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={onSelect}
                className={`${BUTTON} border-[--border-default] text-[--text-secondary] hover:border-[--brand-500]`}
              >
                {candidateCount > PAYMENT_BATCH_LIMIT
                  ? `Selecionar ${PAYMENT_BATCH_LIMIT} de ${candidateCount}`
                  : `Selecionar ${candidateCount}`}
              </button>
            )
          )}
          {!selecting && canUndo && (
            <button
              type="button"
              disabled={disabled}
              onClick={onUndo}
              className={`${BUTTON} border-[--warning-border] bg-[--warning-bg] text-[--warning-text]`}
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

      {selecting && (
        <div className="flex flex-wrap gap-2 pb-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onMark(PAYMENT_STATUS.PAID)}
            className={`${BUTTON} flex-1 border-[--success-border] bg-[--success-bg] text-[--success-text] sm:flex-none`}
          >
            Marcar como pagas
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onMark(PAYMENT_STATUS.PENDING)}
            className={`${BUTTON} flex-1 border-[--warning-border] bg-[--warning-bg] text-[--warning-text] sm:flex-none`}
          >
            Marcar como pendentes
          </button>
        </div>
      )}
    </div>
  )
}
