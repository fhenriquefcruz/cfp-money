import React from 'react'
import { reportShortcuts, resolveReportPeriod } from '../domain/reportPeriod'
import MonthPicker from './MonthPicker'

// De um mês até outro, de qualquer ano. Os atalhos só preenchem as duas pontas.
export default function ReportPeriodPicker({ period, onChange }) {
  const change = (next) => onChange(resolveReportPeriod({ ...period, ...next }))

  return (
    <div role="group" aria-label="Período do relatório" className="grid min-w-0 gap-2">
      <div className="grid min-w-0 grid-cols-2 gap-2">
        {[
          ['from', 'De', 'Primeiro mês do relatório'],
          ['to', 'Até', 'Último mês do relatório'],
        ].map(([end, text, label]) => (
          <div key={end} className="grid min-w-0 gap-1 text-xs text-[--text-tertiary]">
            <span aria-hidden="true">{text}</span>
            <MonthPicker
              value={period[end]}
              onChange={(month) => change({ [end]: month })}
              label={label}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-1 gap-y-0">
        {reportShortcuts().map(({ label, from, to }) => (
          <button
            key={label}
            type="button"
            onClick={() => onChange({ from, to })}
            aria-pressed={period.from === from && period.to === to}
            className="min-h-11 rounded-full px-3 text-xs font-bold text-[--text-brand] hover:bg-[--bg-hover] aria-pressed:bg-[--brand-100] aria-pressed:text-[--brand-700]"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
