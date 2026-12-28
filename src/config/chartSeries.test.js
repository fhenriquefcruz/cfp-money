import { afterEach, describe, expect, it, vi } from 'vitest'
import { barSeries, lineSeries } from './chartSeries'

describe('animação dos gráficos', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [true, false],
    [false, true],
  ])('com menos movimento = %s, anima = %s', (matches, expected) => {
    vi.stubGlobal('matchMedia', () => ({ matches }))
    expect(lineSeries().isAnimationActive).toBe(expected)
    expect(barSeries().isAnimationActive).toBe(expected)
  })
})
