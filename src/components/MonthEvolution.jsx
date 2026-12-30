import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { buildEvolution } from '../domain/evolution'
import { formatCurrency } from '../utils'
import { InvestmentIcon } from './icons'
import SummarySection from './SummarySection'

const RANGES = [6, 12, 24]
const compact = (value) =>
  value === 0
    ? '0'
    : new Intl.NumberFormat('pt-BR', {
        notation: 'compact',
        maximumFractionDigits: Math.abs(value) < 1000 ? 0 : 1,
      }).format(value)

// Quando não cabe um valor por coluna, só o mês escolhido mostra o dele.
const RESULT_VISIBILITY = { 6: 'max-[359px]:hidden', 12: 'max-xl:hidden', 24: 'hidden' }

const describe = ({ fullMonth, income, expenses, balance }) =>
  `${fullMonth}: recebeu ${formatCurrency(income)}, gastou ${formatCurrency(expenses)}, ${
    balance < 0 ? `faltou ${formatCurrency(-balance)}` : `sobrou ${formatCurrency(balance)}`
  }`

// Cada mês é uma coluna: vermelho é o que saiu, azul é o que sobrou e o traço verde é o que entrou.
export default function MonthEvolution({ getMonths, monthCount }) {
  const [range, setRange] = useState(6)
  const [choice, setChoice] = useState({})
  const plotsRef = useRef(null)
  // Um mês a mais, fora do gráfico, para comparar o primeiro da faixa.
  const { months: all } = buildEvolution(getMonths(range + 1))
  const { months, top, average, bestKey, worstKey } = buildEvolution(all.slice(-range))
  // A escolha vale enquanto o Início está no mesmo mês; ao mudar o mês do topo, o gráfico o segue.
  const end = months.at(-1).monthKey
  const selected =
    (choice.end === end && months.find(({ monthKey }) => monthKey === choice.key)) || months.at(-1)
  const setChosenKey = (key) => setChoice({ key, end })
  const position = months.indexOf(selected)
  const previous = all[position + all.length - months.length - 1]
  const change = previous?.active && selected.active ? selected.expenses - previous.expenses : null
  const rows = range === 24 ? [months.slice(0, 12), months.slice(12)] : [months]

  const move = (event) => {
    if (!event.target.closest('[data-month]')) return
    const target = {
      ArrowLeft: position - 1,
      ArrowRight: position + 1,
      Home: 0,
      End: months.length - 1,
    }[event.key]
    if (target === undefined || !months[target]) return
    event.preventDefault()
    setChosenKey(months[target].monthKey)
    plotsRef.current.querySelectorAll('[data-month]')[target].focus()
  }

  return (
    <SummarySection
      id="evolucao"
      className="month-evolution"
      icon={InvestmentIcon}
      title="Evolução dos meses"
      summary={
        average > 0 ? `Gasto médio de ${formatCurrency(average)}` : 'Receitas e despesas mês a mês'
      }
      collapsible={false}
      aside={
        <div
          role="group"
          aria-label="Quantos meses mostrar"
          className="flex rounded-full bg-[--bg-hover]"
        >
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              disabled={value > 6 && monthCount <= RANGES[RANGES.indexOf(value) - 1]}
              onClick={() => setRange(value)}
              aria-pressed={range === value}
              aria-label={`${value} meses`}
              className="min-h-11 min-w-11 rounded-full text-xs font-bold text-[--text-secondary] disabled:opacity-40 aria-pressed:bg-[--segment-active] aria-pressed:text-[--text-primary]"
            >
              {value}
            </button>
          ))}
        </div>
      }
    >
      <div ref={plotsRef} onKeyDown={move} className="flex min-h-[260px] flex-1 flex-col gap-4">
        {rows.map((row, index) => (
          <Plot
            key={`${range}-${index}`}
            {...{ range, top, average, bestKey, worstKey, selected }}
            months={row}
            onSelect={setChosenKey}
          />
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[--text-secondary]">
        {[
          ['Recebido', 'w-3 h-[3px] bg-[--success-icon]'],
          ['Gasto', 'w-3 h-3 bg-[--danger-icon]'],
          ['Sobra', 'w-3 h-3 bg-[--brand-500]'],
        ].map(([label, look]) => (
          <li key={label} className="flex items-center gap-1.5">
            <i aria-hidden="true" className={clsx('rounded-[2px]', look)} />
            {label}
          </li>
        ))}
        {average > 0 && (
          <li className="flex items-center gap-1.5">
            <i
              aria-hidden="true"
              className="w-5 border-t-2 border-dashed border-[--text-primary]"
            />
            Gasto médio
          </li>
        )}
      </ul>

      <div className="mt-3 border-t border-[--border-subtle] pt-2">
        <div className="flex items-center gap-1">
          <p
            aria-live="polite"
            className="min-w-0 flex-1 text-sm font-black text-[--text-primary] first-letter:uppercase"
          >
            {selected.fullMonth}
          </p>
          {[
            [ChevronLeft, -1, 'Ver o mês anterior no gráfico'],
            [ChevronRight, 1, 'Ver o mês seguinte no gráfico'],
          ].map(([Icon, step, label]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              aria-disabled={!months[position + step]}
              onClick={() =>
                months[position + step] && setChosenKey(months[position + step].monthKey)
              }
              className="flex h-11 w-11 items-center justify-center rounded-full text-[--text-secondary] hover:bg-[--bg-hover] aria-disabled:opacity-30"
            >
              <Icon size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
        <dl className="grid gap-1 text-xs sm:grid-cols-3 sm:gap-2 text-[--text-tertiary]">
          {[
            ['Recebido', selected.income, 'text-[--success-text]'],
            ['Gasto', selected.expenses, 'text-[--danger-text]'],
            [
              selected.balance < 0 ? 'Faltou' : 'Sobrou',
              Math.abs(selected.balance),
              selected.balance < 0 ? 'text-[--danger-text]' : 'text-[--text-brand]',
            ],
          ].map(([label, value, color]) => (
            <div
              key={label}
              className="flex min-w-0 items-baseline justify-between gap-3 sm:block"
            >
              <dt>{label}</dt>
              <dd
                className={clsx(
                  'text-sm font-black tabular-nums [overflow-wrap:anywhere]',
                  color,
                )}
              >
                {formatCurrency(value)}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-xs text-[--text-tertiary]">
            {change === null
              ? 'A comparação aparece quando houver um mês antes deste.'
              : change === 0
                ? 'Mesmo gasto do mês anterior'
                : `${formatCurrency(Math.abs(change))} ${change > 0 ? 'a mais' : 'a menos'} em gastos que no mês anterior`}
          </p>
          <Link
            to={`/transactions?month=${selected.monthKey}`}
            className="inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
          >
            Ver lançamentos
          </Link>
        </div>
      </div>
    </SummarySection>
  )
}

function Plot({ months, range, top, average, bestKey, worstKey, selected, onSelect }) {
  const plotRef = useRef(null)
  const [firstYear, lastYear] = [months[0], months.at(-1)].map(({ monthKey }) =>
    monthKey.slice(0, 4),
  )
  const years = firstYear === lastYear ? firstYear : `${firstYear.slice(2)}/${lastYear.slice(2)}`
  const share = (value) => `${(Math.max(0, value) / top) * 100}%`

  // Arrastar o dedo pelas colunas troca o mês, sem impedir a rolagem da tela.
  const drag = (event) => {
    if (event.pointerType === 'mouse' && !event.buttons) return
    const column = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-month]')
    if (column && plotRef.current.contains(column)) onSelect(column.dataset.month)
  }

  return (
    <div className="flex min-h-[170px] flex-1 gap-2">
      <div
        aria-hidden="true"
        className="relative mb-6 mt-10 w-10 shrink-0 text-right text-[11px] tabular-nums text-[--text-tertiary]"
      >
        {range === 24 && (
          <span className="absolute -top-10 right-0 font-bold text-[--text-secondary]">
            {years}
          </span>
        )}
        {[1, 0.5, 0].map((mark) => (
          <span
            key={mark}
            className="absolute right-0 translate-y-1/2 whitespace-nowrap"
            style={{ bottom: `${mark * 100}%` }}
          >
            {compact(top * mark)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-6 top-10">
          {[1, 0.5, 0].map((mark) => (
            <span
              key={mark}
              className="absolute inset-x-0 border-t border-[--border-subtle]"
              style={{ bottom: `${mark * 100}%` }}
            />
          ))}
        </div>
        <div
          ref={plotRef}
          role="group"
          aria-label="Meses"
          onPointerMove={drag}
          className="relative flex h-full touch-pan-y"
        >
          {months.map((item) => {
            const isSelected = item === selected
            const spent = item.expenses
            const left = Math.max(0, item.income - spent)
            const note =
              item.monthKey === bestKey ? 'Melhor' : item.monthKey === worstKey ? 'Pior' : ''
            const faded = !isSelected && 'opacity-80'
            return (
              <button
                key={item.monthKey}
                type="button"
                data-month={item.monthKey}
                tabIndex={isSelected || (!months.includes(selected) && item === months[0]) ? 0 : -1}
                aria-pressed={isSelected}
                aria-label={`${describe(item)}${note ? `. ${note} mês` : ''}`}
                onClick={() => onSelect(item.monthKey)}
                className={clsx(
                  'flex min-w-0 flex-1 flex-col items-center rounded-lg',
                  isSelected ? 'bg-[--brand-50]' : 'hover:bg-[--bg-subtle]',
                )}
              >
                <span className="relative mt-10 w-[56%] min-w-2 max-w-7 flex-1">
                  {item.active && (
                    <span
                      className="absolute left-1/2 flex -translate-x-1/2 flex-col items-center pb-1.5 text-[11px] font-extrabold tabular-nums leading-4"
                      style={{ bottom: share(Math.max(spent, item.income)) }}
                    >
                      {note && (
                        <span
                          className={clsx(
                            'rounded-full px-1.5 font-bold',
                            range !== 6 && !isSelected && 'max-lg:hidden',
                            note === 'Melhor'
                              ? 'bg-[--success-bg] text-[--success-text]'
                              : 'bg-[--danger-bg] text-[--danger-text]',
                          )}
                        >
                          {note}
                        </span>
                      )}
                      <span
                        className={clsx(
                          'whitespace-nowrap',
                          item.balance < 0 ? 'text-[--danger-text]' : 'text-[--text-brand]',
                          !isSelected && RESULT_VISIBILITY[range],
                        )}
                      >
                        {item.balance > 0 && '+'}
                        {compact(item.balance)}
                      </span>
                    </span>
                  )}
                  <span className="evolution-column absolute inset-0">
                    <span
                      className={clsx(
                        'absolute inset-x-0 bottom-0 rounded-b-[3px] bg-[--danger-icon]',
                        faded,
                      )}
                      style={{ height: share(spent) }}
                    />
                    {left > 0 && (
                      <span
                        className={clsx('absolute inset-x-0 rounded-t-md bg-[--brand-500]', faded)}
                        style={{
                          bottom: `calc(${share(spent)} + 2px)`,
                          height: `calc(${share(left)} - 2px)`,
                        }}
                      />
                    )}
                    {item.income > 0 && (
                      <span
                        className="absolute -inset-x-[3px] h-[3px] rounded-full bg-[--success-icon] ring-1 ring-[--bg-surface]"
                        style={{ bottom: share(item.income) }}
                      />
                    )}
                  </span>
                </span>
                <span
                  className={clsx(
                    'h-6 text-[11px] leading-6',
                    isSelected
                      ? 'font-black text-[--text-brand]'
                      : 'font-semibold text-[--text-tertiary]',
                  )}
                >
                  {months.length > 6 ? (
                    <>
                      <span className="min-[360px]:hidden">{item.month[0]}</span>
                      <span className="max-[359px]:hidden">{item.month}</span>
                    </>
                  ) : (
                    item.month
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {average > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-6 top-10"
          >
            <span
              className="absolute inset-x-0 h-1 translate-y-1/2 bg-[--bg-surface] py-px"
              style={{ bottom: share(average) }}
            >
              <span className="block border-t-2 border-dashed border-[--text-primary]" />
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
