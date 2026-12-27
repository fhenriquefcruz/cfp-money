import { expect, test } from 'vitest'
import { dateGroupMeta } from './dateGroups'

const today = new Date('2026-01-01T10:00:00')

test.each([
  ['2026-01-01', 'Hoje', '01', 'jan'],
  ['2025-12-31', 'Ontem', '31', 'dez'],
  ['2026-01-02', 'Sexta-feira', '02', 'jan'],
  ['2025-12-25', 'Quinta-feira, 2025', '25', 'dez'],
])('%s vira %s', (date, relative, day, month) => {
  expect(dateGroupMeta(date, today)).toEqual({ relative, day, month })
})
