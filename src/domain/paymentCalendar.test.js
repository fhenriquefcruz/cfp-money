import { describe, expect, test } from 'vitest'
import { buildPaymentCalendar, initialCalendarDay } from './paymentCalendar'

const now = new Date(2026, 11, 15, 12)
const bill = (date, status, amount = 10) => ({ id: `${date}${status}`, date, status, amount })

describe('folhinha das contas', () => {
  test('monta o mês com o dia da semana certo e soma por dia', () => {
    const calendar = buildPaymentCalendar(
      [bill('2026-12-10', 'paid', 0.1), bill('2026-12-10', 'pending', 0.2)],
      '2026-12',
      now,
    )
    expect(calendar.days).toHaveLength(31)
    expect(calendar.blanksBefore).toBe(2)
    expect(calendar.days[9]).toMatchObject({ amount: 0.3, state: 'pending' })
    expect(calendar.days[14].isToday).toBe(true)
    expect(calendar.closed).toBe(false)
  })

  test('o dia mostra o pior estado e lista o mais urgente primeiro', () => {
    const { days } = buildPaymentCalendar(
      ['paid', 'pending', 'overdue', 'unknown'].map((status) => bill('2026-12-05', status)),
      '2026-12',
      now,
    )
    expect(days[4].state).toBe('overdue')
    expect(days[4].items.map(({ status }) => status)).toEqual([
      'overdue',
      'unknown',
      'pending',
      'paid',
    ])
  })

  test('conta sem dia não some da folhinha', () => {
    const calendar = buildPaymentCalendar([bill('', 'pending')], '2026-12', now)
    expect(calendar.undated).toHaveLength(1)
  })

  test('fecha o mês só quando tudo está pago', () => {
    expect(buildPaymentCalendar([bill('2026-12-01', 'paid')], '2026-12', now).closed).toBe(true)
    expect(buildPaymentCalendar([], '2026-12', now).closed).toBe(false)
  })

  test.each([
    [
      'atraso antes de tudo',
      [
        ['03', 'overdue'],
        ['15', 'pending'],
      ],
      3,
    ],
    [
      'hoje antes da próxima',
      [
        ['15', 'paid'],
        ['20', 'pending'],
      ],
      15,
    ],
    [
      'a próxima conta',
      [
        ['02', 'unknown'],
        ['20', 'pending'],
      ],
      20,
    ],
    [
      'a última, com tudo pago',
      [
        ['02', 'paid'],
        ['08', 'paid'],
      ],
      8,
    ],
  ])('abre em: %s', (_, entries, day) => {
    const bills = entries.map(([date, status]) => bill(`2026-12-${date}`, status))
    expect(initialCalendarDay(buildPaymentCalendar(bills, '2026-12', now)).day).toBe(day)
  })

  test('sem contas, não abre dia nenhum', () => {
    expect(initialCalendarDay(buildPaymentCalendar([], '2026-02', now))).toBeNull()
  })
})
