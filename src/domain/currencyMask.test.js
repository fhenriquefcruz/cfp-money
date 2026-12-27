import { maskCurrency, parseCurrency } from './currencyMask'

test('digitar e ler o valor preserva os centavos', () => {
  expect(maskCurrency('')).toBe('')
  expect(maskCurrency('5')).toBe('0,05')
  expect(maskCurrency('123456789')).toBe('1.234.567,89')
  expect(parseCurrency('1.234.567,89')).toBe(1234567.89)
  expect(parseCurrency('')).toBe(0)
})
