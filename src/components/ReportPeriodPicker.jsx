import React from 'react'
import { moveReportEnd, reportShortcuts } from '../domain/reportPeriod'
import MonthPicker from './MonthPicker'

// De um mês até outro, de qualquer ano. Os atalhos só preenchem as duas pontas.
export default function ReportPeriodPicker({ period, onChange, children }) {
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
              onChange={(month) => onChange(moveReportEnd(period, end, month))}
              label={label}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-x-1">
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
        <div className="grid w-full grid-cols-2 gap-2 xl:w-44">{children}</div>
      </div>
    </div>
  )
}
