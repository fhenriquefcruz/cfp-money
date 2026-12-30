import { describe, expect, test } from 'vitest'
import {
  ACCOUNT_TYPES,
  accountBalanceInput,
  formatAccountBalance,
  normalizeAccountFields,
  parseAccountBalance,
  sortAccounts,
} from './accounts'

const valid = {
  name: ' Banco fictício ',
  type: 'bank',
  institution: ' Instituição teste ',
  color: '#3478C9',
  icon: 'landmark',
  initialBalanceCents: 10001,
}

describe('domínio de contas', () => {
  test.each(['bank', 'broker', 'wallet', 'cash', 'other'])('aceita %s', (type) => {
    expect(ACCOUNT_TYPES[type]).toBeTruthy()
    expect(normalizeAccountFields({ ...valid, type }).type).toBe(type)
  })
  test('normaliza sem alterar entrada ou persistir campos externos', () => {
    const input = Object.freeze({
      ...valid,
      id: 'injetado',
      archived: true,
      createdAt: 'fake',
      uid: 'outro',
    })
    expect(normalizeAccountFields(input)).toEqual({
      name: 'Banco fictício',
      type: 'bank',
      institution: 'Instituição teste',
      color: '#3478c9',
      icon: 'landmark',
      initialBalanceCents: 10001,
    })
  })
  test.each([
    { name: '  ' },
    { type: 'invalid' },
    { type: 'constructor' },
    { institution: '' },
    { color: 'red' },
    { icon: 'invalid' },
    { initialBalanceCents: 1.2 },
    { initialBalanceCents: '100' },
    { initialBalanceCents: Infinity },
    { initialBalanceCents: 1e12 },
  ])('rejeita %j', (invalid) => {
    expect(() => normalizeAccountFields({ ...valid, ...invalid })).toThrow()
  })
  test.each([
    { type: ['bank'] },
    { type: { toString: () => 'bank' } },
    { icon: ['landmark'] },
    { icon: { toString: () => 'landmark' } },
    { type: 'cash', institution: 123 },
    { type: 'wallet', institution: null },
    { type: 'other', institution: ['Instituição'] },
  ])('rejeita tipos incorretos sem coerção: %j', (invalid) => {
    expect(() => normalizeAccountFields({ ...valid, ...invalid })).toThrow()
  })
  test('normaliza instituição omitida para tipo em que é opcional', () => {
    expect(
      normalizeAccountFields({ ...valid, type: 'cash', institution: undefined }).institution,
    ).toBe('')
  })
  test('instituição é opcional para dinheiro, carteira e outros', () => {
    for (const type of ['cash', 'wallet', 'other'])
      expect(normalizeAccountFields({ ...valid, type, institution: '' }).institution).toBe('')
  })
  test.each([
    ['0', 0],
    ['0,01', 1],
    ['12.34', 1234],
    ['1.000,00', 100000],
    ['-12,34', -1234],
    ['9999999999,99', 999999999999],
    ['-0', 0],
  ])('converte %s exatamente', (text, cents) => {
    expect(parseAccountBalance(text)).toBe(cents)
    expect(parseAccountBalance(accountBalanceInput(cents))).toBe(cents)
  })
  test.each(['', '1,001', '1e3', 'NaN', 'Infinity', '10000000000'])(
    'rejeita saldo ambíguo %s',
    (text) => {
      expect(() => parseAccountBalance(text)).toThrow()
    },
  )
  test('formata centavos e preserva contas arquivadas na ordenação', () => {
    expect(formatAccountBalance(101)).toMatch(/1,01/)
    const rows = Object.freeze([
      { id: 'b', name: 'Z', archived: true },
      { id: 'a', name: 'A', archived: false },
    ])
    expect(sortAccounts(rows).map((row) => row.id)).toEqual(['a', 'b'])
    expect(rows[0].id).toBe('b')
  })
})
