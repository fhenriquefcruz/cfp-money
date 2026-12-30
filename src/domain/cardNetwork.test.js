import { expect, test } from 'vitest'
import { detectNetwork, networkName } from './cardNetwork'
import { normalizeCreditCard } from './creditCards'

test.each([
  ['411111', 'visa'],
  ['555555', 'mastercard'],
  ['222100', 'mastercard'],
  ['272099', 'mastercard'],
  ['378282', 'amex'],
  ['606282', 'hipercard'],
  ['384100', 'hipercard'],
  ['637095', 'hiper'],
  ['362272', 'diners'],
  ['601111', 'discover'],
  ['353011', 'jcb'],
  ['620000', 'unionpay'],
])('%s é %s', (digits, network) => expect(detectNetwork(digits)).toBe(network))

test('Elo vence a faixa larga da Visa, e só dentro das faixas dela', () => {
  expect(['401178', '438935', '506699', '636368', '650031'].map(detectNetwork)).toEqual(
    Array(5).fill('elo'),
  )
  expect(detectNetwork('401180')).toBe('visa')
  expect(detectNetwork('650034')).toBe('')
})

test('sem os 6 números não arrisca palpite', () => {
  expect(['', '4', '41111', '4111111', '999999', undefined].map(detectNetwork)).toEqual(
    Array(6).fill(''),
  )
})

test('o cadastro guarda só bandeiras conhecidas', () => {
  expect(normalizeCreditCard({ name: 'Inter', network: 'elo' }).network).toBe('elo')
  expect(normalizeCreditCard({ name: 'Inter', network: 'qualquer' }).network).toBe('')
  expect(networkName('amex')).toBe('American Express')
})
