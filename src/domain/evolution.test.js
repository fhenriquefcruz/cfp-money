import { expect, test } from 'vitest'
import { buildEvolution, niceTop } from './evolution'

const month = (monthKey, income, expenses) => ({
  monthKey,
  income,
  expenses,
  balance: income - expenses,
})

test('o topo da escala é redondo e cabe o maior valor', () => {
  expect([0, 90, 1477, 8200, 10_000, 12_001].map(niceTop)).toEqual([
    100, 100, 1500, 10_000, 10_000, 15_000,
  ])
})

test('média e extremos ignoram meses sem lançamento', () => {
  const result = buildEvolution([
    month('2026-09', 0, 0),
    month('2026-10', 100, 50),
    month('2026-11', 100, 130),
    month('2026-12', 200, 60),
  ])
  expect(result).toMatchObject({ average: 80, bestKey: '2026-12', worstKey: '2026-11', top: 200 })
})

test('com poucos meses ou todos iguais, não elege melhor nem pior', () => {
  expect(buildEvolution([month('a', 10, 5), month('b', 10, 6)]).bestKey).toBe('')
  expect(buildEvolution(['a', 'b', 'c'].map((key) => month(key, 10, 5))).worstKey).toBe('')
})

test('mês sem nada continua no gráfico', () => {
  expect(buildEvolution([month('a', 0, 0)])).toMatchObject({ average: 0, top: 100 })
})
