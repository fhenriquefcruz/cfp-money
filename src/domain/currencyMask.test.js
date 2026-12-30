import { maskCurrency, parseCurrency, pasteCurrency } from './currencyMask'

test('digitar e ler o valor preserva os centavos', () => {
  expect(maskCurrency('')).toBe('')
  expect(maskCurrency('5')).toBe('0,05')
  expect(maskCurrency('123456789')).toBe('1.234.567,89')
  expect(parseCurrency('1.234.567,89')).toBe(1234567.89)
  expect(parseCurrency('')).toBe(0)
})

test('colar aceita o valor escrito de qualquer jeito', () => {
  const onChange = vi.fn()
  const paste = (text) => {
    const event = { clipboardData: { getData: () => text }, preventDefault: vi.fn() }
    pasteCurrency(onChange)(event)
    return event.preventDefault.mock.calls.length
  }
  expect(paste('R$ 1.234,5')).toBe(1)
  expect(onChange).toHaveBeenLastCalledWith('1.234,50')
  paste('50')
  expect(onChange).toHaveBeenLastCalledWith('50,00')
  for (const text of ['sem valor', 'US$ 50', '1,234', '2 mil e 500']) expect(paste(text)).toBe(1)
  expect(onChange).toHaveBeenCalledTimes(2)
})
