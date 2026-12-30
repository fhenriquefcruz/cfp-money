import { expect, test } from 'vitest'
import { cleanEmail, isEmail, readDate, readMoney, suggestEmail, writeMoney } from './tolerantInput'

test.each([
  ['50', 5000],
  ['50,5', 5050],
  ['50,', 5000],
  [',90', 90],
  ['1234.56', 123456],
  ['1.234,56', 123456],
  ['1,234.56', 123456],
  ['R$ 1.234', 123400],
  ['r$1234,5', 123450],
  ['1.234.567,89', 123456789],
  ['1,234,567', 123456700],
  ['2 mil', 200000],
  ['1,5 mil reais', 150000],
  ['300 reais', 30000],
  ['-10,00', -1000],
  ['0', 0],
  ['-0', 0],
])('lê o valor %s', (text, cents) => {
  expect(readMoney(text)).toBe(cents)
  expect(readMoney(writeMoney(cents))).toBe(cents)
})

test.each([
  '',
  null,
  'abc',
  '1.2.3',
  '1,23,4',
  '1,234',
  '12,345,6',
  '10,999',
  '1e3',
  '--5',
  'mil',
  '9'.repeat(20),
])('não adivinha valor em %s', (text) => expect(readMoney(text)).toBeNull())

test.each([
  ['5/1', '2026-01-05'],
  ['05/01/27', '2027-01-05'],
  ['5.1.2027', '2027-01-05'],
  ['5-1-2027', '2027-01-05'],
  ['05012027', '2027-01-05'],
  ['2027-01-05', '2027-01-05'],
  ['5 de março de 2027', '2027-03-05'],
  ['1º jan', '2026-01-01'],
  ['10 Dez.', '2026-12-10'],
  ['hoje', '2026-12-31'],
  ['Amanhã', '2027-01-01'],
  ['ontem', '2026-12-30'],
])('lê a data %s', (text, date) => expect(readDate(text, '2026-12-31')).toBe(date))

test.each(['', '31/02/2027', '5/13', '10 xyz', 'abc', '99'])('recusa a data %s', (text) =>
  expect(readDate(text, '2026-12-31')).toBeNull(),
)

test('limpa o e-mail e sugere o provedor certo sem mudar nada sozinho', () => {
  expect(cleanEmail(' Ana@Exemplo.com. ')).toBe('ana@exemplo.com')
  expect(cleanEmail('mailto:ana@exemplo.com')).toBe('ana@exemplo.com')
  expect(isEmail('ana@exemplo.com')).toBe(true)
  expect(isEmail('ana@exemplo')).toBe(false)
  expect(suggestEmail('ana@gmial.com')).toBe('ana@gmail.com')
  expect(suggestEmail('ana@gmail.con')).toBe('ana@gmail.com')
  expect(suggestEmail('ana@hotmai.com')).toBe('ana@hotmail.com')
  expect(suggestEmail('ana@gmail.com')).toBe('')
  expect(suggestEmail('ana@yahoo.com')).toBe('')
  expect(suggestEmail('ana@empresa.com.br')).toBe('')
  expect(suggestEmail('ana')).toBe('')
})
