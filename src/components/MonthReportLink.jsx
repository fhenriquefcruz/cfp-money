import React from 'react'
import { Link } from 'react-router-dom'

const BARS = [
  ['income', 'bg-[--leaf-income]'],
  ['expenses', 'bg-[--leaf-expense]'],
  ['balance', 'bg-[--leaf-balance]'],
]

// A folhinha vira e mostra o mês em três barras: receitas, despesas e resultado.
// No toque não há mouse, então ela já aparece virada.
export default function MonthReportLink({ month, monthName, summary }) {
  const values = BARS.map(([key, color]) => {
    const value = Number(summary[key]) || 0
    return [key, value < 0 ? 'bg-[--leaf-expense]' : color, Math.abs(value)]
  })
  const largest = Math.max(...values.map(([, , value]) => value))

  return (
    <Link
      to={`/reports?from=${month}&to=${month}`}
      aria-label={`Relatório de ${monthName} de ${month.slice(0, 4)}`}
      className="month-report flex h-[52px] min-w-0 flex-1 items-center gap-3 rounded-full border border-white/40 pl-2.5 pr-4 text-white no-underline hover:border-white hover:no-underline focus-visible:border-white max-[359px]:flex-none sm:w-[188px] sm:flex-none"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-8 shrink-0 flex-col overflow-hidden rounded-lg bg-white text-center"
      >
        <span className="bg-[--hero-ink] text-[9px] font-extrabold uppercase leading-[13px] text-white">
          {monthName.slice(0, 3)}
        </span>
        <span className="month-report__leaf relative flex-1">
          <span className="month-report__front absolute inset-0 grid grid-cols-4 place-content-center gap-0.5 px-[5px]">
            {Array.from({ length: 12 }, (_, day) => (
              <span key={day} className="h-1 rounded-[1px] bg-[--hero-ink] opacity-30" />
            ))}
          </span>
          <span className="month-report__back absolute inset-0 flex items-end justify-center gap-[3px] px-1 pb-1">
            {largest > 0 &&
              values.map(([key, color, value]) => (
                <span
                  key={key}
                  className={`w-[5px] rounded-t-[2px] ${color}`}
                  style={{ height: `${Math.max(8, (value / largest) * 100)}%` }}
                />
              ))}
          </span>
        </span>
      </span>
      <span className="grid min-w-0 text-left text-sm font-bold leading-tight">
        Relatório
        <span className="month-report__month truncate text-xs font-semibold text-[--hero-text]">
          de {monthName}
        </span>
      </span>
    </Link>
  )
}
