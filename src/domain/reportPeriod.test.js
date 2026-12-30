import { expect, it } from 'vitest'
import { countMonths, reportShortcuts, resolveReportPeriod } from './reportPeriod'

const now = new Date(2026, 11, 30)

it('sem escolha, abre no mês atual', () => {
  expect(resolveReportPeriod({}, now)).toEqual({ from: '2026-12', to: '2026-12' })
  expect(resolveReportPeriod({ from: 'x', to: '2026-13', month: '0001-01' }, now)).toEqual({
    from: '2026-12',
    to: '2026-12',
  })
})

it('aceita o período trocado, uma ponta só e o endereço antigo', () => {
  expect(resolveReportPeriod({ from: '2027-12', to: '2025-01' }, now)).toEqual({
    from: '2025-01',
    to: '2027-12',
  })
  expect(resolveReportPeriod({ to: '2026-03' }, now)).toEqual({ from: '2026-03', to: '2026-03' })
  expect(resolveReportPeriod({ month: '2026-09' }, now)).toEqual({ from: '2026-09', to: '2026-09' })
})

it('conta os meses incluindo as duas pontas, sem limite', () => {
  expect(countMonths({ from: '2026-12', to: '2026-12' })).toBe(1)
  expect(countMonths({ from: '2024-01', to: '2026-12' })).toBe(36)
})

it('os atalhos seguem o calendário', () => {
  expect(reportShortcuts(now).map(({ from, to }) => `${from} ${to}`)).toEqual([
    '2026-12 2026-12',
    '2026-01 2026-12',
    '2026-01 2026-12',
    '2025-01 2025-12',
  ])
})
