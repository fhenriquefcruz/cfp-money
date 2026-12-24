import { searchWords, transactionMatchesSearch } from './textSearch'

const transaction = {
  type: 'expense',
  description: 'Padaria São João',
  categoryName: 'Alimentação',
  notes: 'café da manhã',
  amount: 1234.5,
  date: '2026-02-10',
}
const matches = (query, fields) =>
  transactionMatchesSearch({ ...transaction, ...fields }, searchWords(query))

test('ignora acentos e a ordem das palavras', () => {
  expect(matches('joao padaria')).toBe(true)
  expect(matches('cafe alimentacao')).toBe(true)
  expect(matches('joao mercado')).toBe(false)
  expect(matches('   ')).toBe(true)
})

test('reconhece o valor nos formatos usuais', () => {
  ;['1.234,50', '1234,5', '1234.50', '1234', 'R$ 1.234', 'R$1234,50'].forEach((query) =>
    expect(matches(query), query).toBe(true),
  )
})

test('valor sem centavos não traz valores maiores que apenas começam igual', () => {
  expect(matches('18', { amount: 180 })).toBe(false)
  expect(matches('180', { amount: 180 })).toBe(true)
  expect(matches('10', { amount: 55 })).toBe(false)
})

test('reconhece datas, com ou sem zero à esquerda', () => {
  ;['10/02', '10/2/2026', '10/02/2026'].forEach((query) => expect(matches(query), query).toBe(true))
  expect(matches('11/02')).toBe(false)
})

test('número na descrição continua sendo encontrado', () => {
  expect(matches('1/3', { description: 'Bike 1/3', amount: 10 })).toBe(true)
})

test('lançamento incompleto não quebra a busca', () => {
  expect(transactionMatchesSearch({}, searchWords('10/02 40'))).toBe(false)
})
