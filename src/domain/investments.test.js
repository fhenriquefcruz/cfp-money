import {
  applyInvestmentMovement,
  investmentAlerts,
  investmentReturn,
  normalizeInvestmentFields,
  parseMoneyToCents,
  summarizeInvestments,
} from './investments'

const TODAY = '2026-12-24'
const base = {
  name: ' CDB fictício ',
  institution: '',
  kind: 'fixed_income',
  investedCents: 100_000,
  currentCents: 110_000,
  valuedAt: '2026-12-20',
  maturityDate: '',
}

test('lê valores em reais nos formatos usuais e recusa os ambíguos', () => {
  expect(['1.234,56', '1234,56', '1234.56', 'R$ 1.234', '0'].map(parseMoneyToCents)).toEqual([
    123456, 123456, 123456, 123400, 0,
  ])
  ;['', '-1', 'abc', '1,234'].forEach((value) =>
    expect(() => parseMoneyToCents(value), value).toThrow(),
  )
})

test('normaliza o cadastro e recusa dados inválidos', () => {
  expect(normalizeInvestmentFields(base, TODAY)).toMatchObject({
    name: 'CDB fictício',
    maturityDate: null,
  })
  ;[
    { name: ' ' },
    { kind: 'toString' },
    { investedCents: -1 },
    { currentCents: 1.5 },
    { valuedAt: '2026-12-25' },
    { valuedAt: '2026-02-30' },
    { maturityDate: 'amanhã' },
  ].forEach((change) =>
    expect(() => normalizeInvestmentFields({ ...base, ...change }, TODAY)).toThrow(),
  )
})

test('calcula a rentabilidade simples sem dividir por zero', () => {
  expect(investmentReturn(base)).toEqual({ gainCents: 10_000, percent: 10 })
  expect(investmentReturn({ investedCents: 0, currentCents: 500 }).percent).toBeNull()
  expect(
    summarizeInvestments([base, { ...base, investedCents: 100_000, currentCents: 90_000 }]),
  ).toMatchObject({ investedCents: 200_000, currentCents: 200_000, gainCents: 0, percent: 0 })
})

test('aporte soma nos dois valores e resgate preserva a rentabilidade do restante', () => {
  expect(
    applyInvestmentMovement(base, { type: 'contribution', amountCents: 5_000 }, TODAY),
  ).toEqual({ investedCents: 105_000, currentCents: 115_000 })
  const after = applyInvestmentMovement(base, { type: 'withdrawal', amountCents: 55_000 }, TODAY)
  expect(after).toEqual({ investedCents: 50_000, currentCents: 55_000 })
  expect(investmentReturn(after).percent).toBe(10)
  expect(
    applyInvestmentMovement(base, { type: 'withdrawal', amountCents: 110_000 }, TODAY),
  ).toEqual({ investedCents: 0, currentCents: 0 })
  expect(() =>
    applyInvestmentMovement(base, { type: 'withdrawal', amountCents: 110_001 }, TODAY),
  ).toThrow('maior que o valor atual')
})

test('novo valor não aceita data futura nem anterior à última', () => {
  const value = (date) =>
    applyInvestmentMovement(base, { type: 'valuation', amountCents: 120_000, date }, TODAY)
  expect(value(TODAY)).toEqual({ currentCents: 120_000, valuedAt: TODAY })
  expect(() => value('2026-12-25')).toThrow('futuro')
  expect(() => value('2026-12-01')).toThrow('mais recente')
})

test('alerta vencimento próximo, vencido e valor desatualizado', () => {
  const texts = (change) => investmentAlerts({ ...base, ...change }, TODAY).map(({ text }) => text)
  expect(texts({})).toEqual([])
  expect(texts({ maturityDate: '2026-12-25' })).toEqual(['Vence amanhã.'])
  expect(texts({ maturityDate: '2027-01-23' })).toEqual(['Vence em 30 dias.'])
  expect(texts({ maturityDate: '2027-01-24' })).toEqual([])
  expect(texts({ maturityDate: '2026-12-01' })).toEqual(['Já venceu. Confira o resgate.'])
  expect(texts({ valuedAt: '2026-11-23' })).toEqual(['Valor informado há 31 dias. Atualize.'])
  expect(texts({ valuedAt: '2026-01-01', currentCents: 0 })).toEqual([])
})
