import { expect, test } from 'vitest'
import {
  cleanEmail,
  isEmail,
  moneyProblem,
  readDate,
  readMoney,
  readPastedMoney,
  suggestEmail,
  writeMoney,
} from './tolerantInput'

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
  ['1 234,56', 123456],
  ['-10,00', -1000],
  ['-R$ 10', -1000],
  ['R$ -10', -1000],
  ['R$              1.234,56', 123456],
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
  '- R$ -5',
  '0.500',
  '10 reais 50',
  '100 200',
  'R$ 100 R$ 200',
  '2 mil e 500',
  '1,5 milhão',
  'US$ 50',
  'R$',
  'mil',
  '9'.repeat(20),
])('não adivinha valor em %s', (text) => expect(readMoney(text)).toBeNull())

test.each([
  ['5/1', '2027-01-05'],
  ['20/12', '2026-12-20'],
  ['29/2/2028', '2028-02-29'],
  ['05/01/27', '2027-01-05'],
  ['5.1.2027', '2027-01-05'],
  ['5-1-2027', '2027-01-05'],
  ['05012027', '2027-01-05'],
  ['2027-01-05', '2027-01-05'],
  ['5 de março de 2027', '2027-03-05'],
  ['1º jan', '2027-01-01'],
  ['10 Dez.', '2026-12-10'],
  ['hoje', '2026-12-31'],
  ['Amanhã', '2027-01-01'],
  ['ontem', '2026-12-30'],
])('lê a data %s', (text, date) => expect(readDate(text, '2026-12-31')).toBe(date))

test.each(['', 'constructor', '29/2', '31/02/2027', '5/13', '10 xyz', 'abc', '99'])(
  'recusa a data %s',
  (text) => expect(readDate(text, '2026-12-31')).toBeNull(),
)

test('limpa o e-mail e sugere o provedor certo sem mudar nada sozinho', () => {
  expect(cleanEmail(' Ana@Exemplo.com. ')).toBe('ana@exemplo.com')
  expect(cleanEmail('mailto:ana@exemplo.com')).toBe('ana@exemplo.com')
  expect(isEmail('ana@exemplo.com')).toBe(true)
  expect(isEmail('ana@exemplo')).toBe(false)
  expect(cleanEmail('Ana Silva <ana@exemplo.com>')).toBe('ana@exemplo.com')
  for (const wrong of ['ana silva@exemplo.com', 'ana@gmail..com', 'ana@.com', '@exemplo.com'])
    expect(isEmail(wrong)).toBe(false)
  expect(isEmail('ana@mail.empresa.com.br')).toBe(true)
  expect(suggestEmail('ana@ymail.com')).toBe('')
  expect(suggestEmail('ana@mail.com')).toBe('')
  expect(suggestEmail('ana@gmial.com')).toBe('ana@gmail.com')
  expect(suggestEmail('ana@gmail.con')).toBe('ana@gmail.com')
  expect(suggestEmail('ana@hotmai.com')).toBe('ana@hotmail.com')
  expect(suggestEmail('ana@gmail.com')).toBe('')
  expect(suggestEmail('ana@yahoo.com')).toBe('')
  expect(suggestEmail('ana@empresa.com.br')).toBe('')
  expect(suggestEmail('ana')).toBe('')
})

test('o problema do valor é dito com precisão', () => {
  expect(moneyProblem('')).toBe('Escreva um valor, como 500 ou 1.234,56.')
  expect(moneyProblem(' ', { optional: true })).toBe('')
  expect(moneyProblem('1,234')).toBe('Não entendi o valor. Escreva como 500 ou 1.234,56.')
  expect(moneyProblem('-5')).toBe('O valor não pode ser negativo.')
  expect(moneyProblem('0')).toBe('O valor precisa ser maior que zero.')
  expect(moneyProblem('0', { zero: true })).toBe('')
  expect(moneyProblem('500')).toBe('')
})

test.each([
  ['R$ 50 no mercado', 5000],
  ['Total: R$ 1.234,56.', 123456],
  ['1.234,56', 123456],
  ['US$ 50', null],
  ['50 no mercado', null],
  ['R$ 1,5 milhão', null],
  ['R$ 1.234,567', null],
  ['R$ 50 em 2 vezes', null],
  ['1,234', null],
])('lê %s quando colado', (text, cents) => expect(readPastedMoney(text)).toBe(cents))
