import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TransactionSummary } from './TransactionSummary'
import { Button } from './ui'

const ARROW =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[--border-default] text-[--text-secondary] hover:border-[--brand-400] hover:bg-[--brand-50] hover:text-[--text-brand]'

// O mês exibido e os totais dele, em um bloco só.
export default function TransactionPeriodCard({
  monthTitle,
  rangeLabel,
  range,
  summary,
  isCurrentMonth,
  onMove,
  onReset,
  children,
}) {
  return (
    <div className="aurora-card rounded-3xl p-3 sm:p-4">
      {monthTitle ? (
        <div
          role="group"
          aria-label="Mês exibido"
          className="flex items-center gap-1 min-[360px]:gap-3"
        >
          <button
            type="button"
            onClick={() => onMove(-1)}
            aria-label="Ver mês anterior"
            className={ARROW}
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-base font-black tracking-tight text-[--text-primary] min-[360px]:text-xl sm:text-2xl">
              {monthTitle}
            </p>
            <p className="text-xs text-[--text-tertiary]">
              {summary.count} {summary.count === 1 ? 'lançamento' : 'lançamentos'}
            </p>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={onReset}
                className="min-h-11 text-xs font-bold text-[--text-brand] hover:underline"
              >
                Voltar ao mês atual
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onMove(1)}
            aria-label="Ver próximo mês"
            className={ARROW}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-black text-[--text-primary]">{rangeLabel}</p>
            <p className="text-xs text-[--text-tertiary]">
              {range.from || 'Início'} → {range.to || 'Hoje'}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onReset}>
            Voltar à navegação mensal
          </Button>
        </div>
      )}
      {children}
      <TransactionSummary summary={summary} />
    </div>
  )
}
