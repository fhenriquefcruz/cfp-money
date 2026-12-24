import React from 'react'
import { formatCurrency } from '../utils'

const field =
  'min-h-11 w-full min-w-0 rounded-lg border border-[--border-default] bg-[--bg-surface] px-2 text-sm text-[--text-primary] focus:outline-none focus:ring-2 focus:ring-[--brand-500]'

// Cada parcela nasce sugerida e pode ter valor e data próprios.
export default function CardInstallmentsEditor({ items, total, onChange, maskAmount, error }) {
  if (!items.length) return null

  const sum = items.reduce((cents, item) => cents + Math.round(item.amount * 100), 0) / 100

  return (
    <fieldset className="space-y-2 rounded-xl border border-[--brand-200] bg-[--bg-surface] p-3">
      <legend className="px-1 text-xs font-bold text-[--text-secondary]">
        Valor e data de cada parcela
      </legend>
      <ol className="max-h-64 space-y-2 overflow-y-auto p-0.5">
        {items.map((item, index) => (
          <li
            key={index}
            className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 min-[380px]:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.2fr)]"
          >
            <span className="text-xs font-bold tabular-nums text-[--text-secondary]">
              {index + 1}/{items.length}
            </span>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`Valor da parcela ${index + 1}`}
              value={maskAmount(item.amount)}
              onChange={(event) =>
                onChange(index, {
                  amount: Number(event.target.value.replace(/\D/g, '').slice(0, 11)) / 100,
                })
              }
              className={`${field} tabular-nums`}
            />
            <input
              type="date"
              aria-label={`Data de pagamento da parcela ${index + 1}`}
              value={item.dueDate}
              onChange={(event) => onChange(index, { dueDate: event.target.value })}
              className={`${field} col-start-2 min-[380px]:col-start-auto`}
            />
          </li>
        ))}
      </ol>
      <p className="text-xs text-[--text-secondary]" aria-live="polite">
        Soma das parcelas: <strong>{formatCurrency(sum)}</strong>
        {sum !== total && `. O valor informado foi ${formatCurrency(total)}; vale a soma.`}
      </p>
      {error && (
        <p className="text-xs text-[--danger-text]" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
