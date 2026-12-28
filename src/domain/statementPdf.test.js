import { expect, test } from 'vitest'
import { PAGE, textWidth, toWinAnsi, wrapText } from '../utils/pdfWriter'
import { buildStatementPdf, monthRange, statementRow, statementTitle } from './statementPdf'

const read = (bytes) => Buffer.from(bytes).toString('latin1')
const texts = (bytes) =>
  [...read(bytes).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((match) =>
    match[1].replace(/\\(.)/g, '$1').replace(/\u00a0/g, ' '),
  )
const expense = (id, extra = {}) => ({
  id,
  type: 'expense',
  paymentMethod: 'pix',
  paymentStatus: 'paid',
  date: '2026-12-05',
  dueDate: '2026-12-05',
  description: `Compra ${id}`,
  categoryName: 'Lazer',
  amount: 10,
  ...extra,
})

test('mostra totais, contas do período, categorias e lançamentos', () => {
  const content = texts(
    buildStatementPdf({
      transactions: [
        { id: 's', type: 'income', amount: 1000, date: '2026-12-01', description: 'Salário' },
        expense('a', { amount: 40.55 }),
        expense('b', { amount: 9.45, paymentStatus: 'pending', dueDate: '2026-12-20' }),
      ],
      range: monthRange('2026-12'),
      now: new Date(2026, 11, 10, 12),
    }),
  )
  expect(content).toEqual(
    expect.arrayContaining([
      'Relatório de dezembro de 2026',
      'R$ 1.000,00',
      'R$ 50,00',
      'R$ 950,00',
      'Contas do período',
      'R$ 40,55',
      'R$ 9,45',
      'Para onde foi o dinheiro',
      'Lazer',
      '100%',
      '3 lançamentos',
      'Salário',
      'A pagar',
      'Página 1 de 1',
    ]),
  )
})

test('com filtros, não mostra contas do período que consideram o mês inteiro', () => {
  const content = texts(
    buildStatementPdf({
      transactions: [expense('a')],
      range: monthRange('2026-12'),
      filters: 'Despesas',
    }),
  )
  expect(content).not.toContain('Contas do período')
  expect(content.some((text) => text.includes('Despesas'))).toBe(true)
})

test('não omite lançamentos e mantém tudo dentro da página', () => {
  const bytes = buildStatementPdf({
    transactions: Array.from({ length: 301 }, (_, index) =>
      expense(`n${index}`, { description: `Item ${index} ${'comprido '.repeat(20)}` }),
    ),
    range: monthRange('2026-12'),
  })
  const content = read(bytes)
  expect(texts(bytes).filter((text) => /^Item \d+ /.test(text))).toHaveLength(301)

  for (const [, font, size, x, y, text] of content.matchAll(
    /BT \/(F[12]) ([\d.]+) Tf .*? rg ([\d.-]+) ([\d.-]+) Td \(((?:\\.|[^\\)])*)\) Tj/g,
  )) {
    const right = Number(x) + textWidth(text.replace(/\\(.)/g, '$1'), Number(size), font === 'F2')
    expect(Number(x)).toBeGreaterThan(20)
    expect(right).toBeLessThan(PAGE.width - 20)
    expect(Number(y)).toBeGreaterThan(20)
  }
})

test('a tabela de posições do arquivo aponta para os objetos certos', () => {
  const content = read(buildStatementPdf({ transactions: [expense('a')] }))
  const start = Number(content.match(/startxref\n(\d+)/)[1])
  expect(content.slice(start, start + 4)).toBe('xref')
  const offsets = [...content.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]))
  offsets.forEach((offset, index) => {
    expect(content.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true)
  })
})

test('texto digitado não quebra o arquivo nem vira comando', () => {
  const bytes = buildStatementPdf({
    transactions: [expense('a', { description: 'Pão (50%) \\ ) Tj ET 🛒\n“extra”' })],
  })
  expect(texts(bytes)).toContain('Pão (50%) \\ ) Tj ET \x93extra\x94')
  expect(toWinAnsi('a\u0000\u0085b')).not.toContain('\u0000')
})

test('quebra em linhas e termina em reticências só quando não cabe', () => {
  expect(wrapText('Mercado', 200, 9)).toEqual(['Mercado'])
  expect(wrapText('', 200, 9)).toEqual([''])
  const lines = wrapText('palavra '.repeat(30), 100, 9, { lines: 2 })
  expect(lines).toHaveLength(2)
  expect(lines[1].endsWith('\x85')).toBe(true)
  const long = wrapText('x'.repeat(200), 100, 9, { lines: 2 })
  expect(long).toHaveLength(1)
  expect(textWidth(long[0], 9)).toBeLessThanOrEqual(100)
})

test.each([
  [monthRange('2026-12'), 'Relatório de dezembro de 2026'],
  [monthRange('2026-07', '2026-12'), 'Relatório de julho a dezembro de 2026'],
  [monthRange('2026-11', '2027-02'), 'Relatório de novembro de 2026 a fevereiro de 2027'],
  [{ from: '2026-12-05', to: '2026-12-31' }, 'Relatório de 05/12/2026 a 31/12/2026'],
  [{ from: '2026-12-05', to: '' }, 'Relatório a partir de 05/12/2026'],
  [{}, 'Relatório completo'],
])('título de %o', (range, title) => {
  expect(statementTitle(range)).toBe(title)
})

test('situação, parcela e mês em que a compra é paga', () => {
  expect(
    statementRow(
      expense('a', {
        paymentMethod: 'credit_card',
        date: '2026-11-20',
        purchaseDate: '2026-11-20',
        dueDate: '2026-12-12',
        isCreditPurchase: true,
        isInstallment: true,
        installmentNum: 2,
        installmentOf: 3,
      }),
    ),
  ).toMatchObject({ description: 'Compra a (2/3)', detail: 'Lazer · Cartão de crédito' })
  expect(statementRow(expense('b', { paymentStatus: 'cancelled' })).status).toBe('Cancelado')
  expect(statementRow({ type: 'income', amount: 5, paymentStatus: 'paid' })).toMatchObject({
    status: 'Recebido',
    amount: expect.stringMatching(/^\+R\$/),
  })
  expect(statementRow({ isSavings: true, savingsMovement: 'withdrawal', amount: 5 }).status).toBe(
    'Retirada',
  )
})
