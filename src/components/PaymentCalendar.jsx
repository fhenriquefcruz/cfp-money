import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { buildPaymentCalendar, calendarState, initialCalendarDay } from '../domain/paymentCalendar'
import { canToggleTransactionPayment } from '../domain/paymentControl'
import { formatCurrency } from '../utils'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const VISIBLE_BILLS = 3

export const DAY_STATES = {
  overdue: { label: 'em atraso', look: 'bg-[--danger-icon] text-[--on-primary]' },
  unknown: {
    label: 'para confirmar',
    look: 'border border-dashed border-[--warning-icon] text-[--warning-text]',
  },
  pending: {
    label: 'a pagar',
    look: 'border border-[--warning-icon] bg-[--warning-bg] text-[--warning-text]',
  },
  paid: {
    label: 'paga',
    look: 'bg-[color-mix(in_srgb,var(--success-icon)_20%,var(--bg-surface))] text-[--success-text]',
  },
}

// A marca muda de forma, não só de cor: visto, exclamação, interrogação ou ponto.
export function DayMark({ state }) {
  if (state === 'paid') return <Check size={11} strokeWidth={3.5} aria-hidden="true" />
  if (state === 'pending')
    return <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
  return (
    <span aria-hidden="true" className="text-[11px] font-black leading-none">
      {state === 'overdue' ? '!' : '?'}
    </span>
  )
}

const compactAmount = (value) =>
  new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: value < 1000 ? 0 : 1,
  }).format(value)

const count = (total) => `${total} ${total === 1 ? 'conta' : 'contas'}`

function dayLabel({ day, items, amount }) {
  const states = Object.entries(DAY_STATES)
    .map(([state, { label }]) => [
      items.filter((item) => calendarState(item.status) === state).length,
      label,
    ])
    .filter(([total]) => total > 0)
    .map(([total, label]) => `${total} ${label === 'paga' && total > 1 ? 'pagas' : label}`)
  return `Dia ${day}: ${count(items.length)}, ${formatCurrency(amount)}, ${states.join(', ')}`
}

export default function PaymentCalendar({ bills, month, onPay }) {
  const calendar = useMemo(() => buildPaymentCalendar(bills, month), [bills, month])
  const [chosen, setChosen] = useState(null)
  // Marcar como paga muda qual seria o primeiro dia; a escolha da pessoa fica onde está.
  const opening = useRef({})
  if (opening.current.month !== month || !opening.current.day) {
    opening.current = { month, day: initialCalendarDay(calendar)?.day }
  }
  useEffect(() => setChosen(null), [month])

  const selected = calendar.days[(chosen ?? opening.current.day) - 1]
  const list = selected?.items.length
    ? { title: `Dia ${selected.day}`, items: selected.items, amount: selected.amount }
    : null

  return (
    <>
      <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label="Dias do mês">
        {WEEKDAYS.map((weekday, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="pb-1 text-[11px] font-semibold text-[--text-tertiary]"
          >
            {weekday}
          </span>
        ))}
        {calendar.days.map((entry) => {
          const { day, items, state, isToday } = entry
          const cell = clsx(
            'flex h-11 flex-col items-center justify-center gap-0.5 rounded-[10px] text-[13px] tabular-nums leading-none',
            isToday && 'ring-2 ring-inset ring-[--brand-500]',
          )
          const style = day === 1 ? { gridColumnStart: calendar.blanksBefore + 1 } : undefined
          if (!items.length)
            return (
              <span key={day} style={style} className={clsx(cell, 'text-[--text-tertiary]')}>
                {day}
                {isToday && <span className="sr-only">, hoje</span>}
              </span>
            )
          return (
            <button
              key={day}
              type="button"
              style={style}
              onClick={() => setChosen(day)}
              aria-pressed={selected === entry}
              aria-label={`${dayLabel(entry)}${isToday ? ', hoje' : ''}`}
              className={clsx(
                cell,
                'font-bold transition-transform duration-100 hover:-translate-y-0.5 active:scale-95',
                calendar.closed
                  ? 'bg-[--success-icon] text-[--on-primary]'
                  : DAY_STATES[state].look,
                selected === entry && 'outline outline-2 outline-offset-1 outline-[--text-primary]',
              )}
            >
              {day}
              <span className="flex h-3 items-center gap-0.5">
                <DayMark state={state} />
                {items.length > 1 && (
                  <span className="text-[10px] font-extrabold xl:hidden">{items.length}</span>
                )}
                <span className="hidden text-[11px] xl:inline">{compactAmount(entry.amount)}</span>
              </span>
            </button>
          )
        })}
      </div>

      {list && <DayBills key={selected.date} {...list} month={month} onPay={onPay} />}
      {calendar.undated.length > 0 && (
        <DayBills
          key={month}
          title="Sem dia definido"
          items={calendar.undated}
          amount={calendar.undated.reduce((total, bill) => total + bill.amount, 0)}
          month={month}
          onPay={onPay}
        />
      )}
    </>
  )
}

function DayBills({ title, items, amount, month, onPay }) {
  const [showAll, setShowAll] = useState(false)
  const sectionRef = useRef(null)
  const paidRef = useRef(false)
  // A conta paga continua no lugar dela: se a lista andasse, um segundo toque pagaria a seguinte.
  const orderRef = useRef(new Map())
  items.forEach(({ id }) => {
    if (!orderRef.current.has(id)) orderRef.current.set(id, orderRef.current.size)
  })
  const ordered = [...items].sort((a, b) => orderRef.current.get(a.id) - orderRef.current.get(b.id))
  const hidden = showAll ? 0 : items.length - VISIBLE_BILLS

  // O botão some quando a conta é paga; o foco fica na lista do dia.
  useEffect(() => {
    if (paidRef.current && !sectionRef.current.contains(document.activeElement)) {
      sectionRef.current.focus({ preventScroll: true })
    }
    paidRef.current = false
  }, [items])

  const pay = (transaction) => {
    paidRef.current = true
    return onPay(transaction)
  }

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={title}
      className="mt-3 border-t border-[--border-subtle] pt-2 outline-none"
    >
      <h3 className="flex items-baseline justify-between gap-3 text-xs font-bold text-[--text-secondary]">
        {title}
        <span className="tabular-nums">{formatCurrency(amount)}</span>
      </h3>
      <ul>
        {ordered.slice(0, showAll ? undefined : VISIBLE_BILLS).map((bill) => (
          <Bill key={bill.id} bill={bill} month={month} onPay={pay} />
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => {
            setShowAll(true)
            sectionRef.current.focus({ preventScroll: true })
          }}
          className="inline-flex min-h-11 items-center text-xs font-bold text-[--text-brand] hover:underline"
        >
          Ver mais {count(hidden)}
        </button>
      )}
    </section>
  )
}

function Bill({ bill, month, onPay }) {
  const [saving, setSaving] = useState(false)
  const state = calendarState(bill.status)
  const canPay = bill.transaction && canToggleTransactionPayment(bill.transaction)

  const pay = async () => {
    if (saving) return
    setSaving(true)
    try {
      await onPay(bill.transaction)
    } catch {
      // O aviso de erro já aparece na tela.
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="flex min-h-11 items-center gap-2 text-[13px]">
      <span
        className={clsx(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md',
          DAY_STATES[state].look,
        )}
      >
        <DayMark state={state} />
        <span className="sr-only">{DAY_STATES[state].label}</span>
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold text-[--text-primary]">
        {bill.name}
      </span>
      <span className="shrink-0 font-bold tabular-nums text-[--text-primary]">
        {formatCurrency(bill.amount)}
      </span>
      {state !== 'paid' &&
        (canPay ? (
          <button
            type="button"
            onClick={pay}
            aria-disabled={saving}
            aria-label={`Marcar ${bill.name} como paga`}
            className="min-h-11 shrink-0 rounded-xl px-2 text-xs font-bold text-[--text-brand] hover:bg-[--brand-50] active:scale-95 aria-disabled:opacity-60"
          >
            {saving ? 'Salvando' : 'Paguei'}
          </button>
        ) : (
          <Link
            to={
              bill.cardId
                ? `/transactions?view=cards&card=${bill.cardId}&month=${month}`
                : `/transactions?month=${month}`
            }
            className="inline-flex min-h-11 shrink-0 items-center px-2 text-xs font-bold text-[--text-brand] hover:underline"
          >
            {bill.cardId ? 'Ver fatura' : 'Ver lançamento'}
          </Link>
        ))}
    </li>
  )
}
