import { expect, test } from 'vitest'
import { cardBrand, cardsForForm, chosenCardId, orderCards, orderWallet } from './cardWallet'

test.each([
  ['Nubank', 'nubank'],
  ['nu da Ana', 'nubank'],
  ['Cartão ITAÚ Click', 'itau'],
  ['Inter', 'inter'],
  ['Banco Inter Gold', 'inter'],
  ['Elo Nanquim', 'black'],
  ['Inter Black', 'black'],
  ['BB', 'bb'],
  ['Ourocard Visa', 'bb'],
  ['Mercado Pago', 'mercadopago'],
  ['MercadoPago', 'mercadopago'],
  ['Caixa Elo', 'caixa'],
  ['Santander SX', 'santander'],
  ['Bradesco Neo', 'bradesco'],
  // Palavras parecidas não podem enganar a cor.
  ['Internacional', 'other'],
  ['Cartão da Nubia', 'other'],
  ['Encaixado', 'other'],
  ['', 'other'],
])('%s usa a cor %s', (name, brand) => {
  expect(cardBrand(name)).toBe(brand)
})

const cards = [
  { id: 'novo', name: 'Novo', createdAt: { toMillis: () => 200 } },
  { id: 'parado', name: 'Parado', active: false, defaultAt: 9, createdAt: { toMillis: () => 1 } },
  { id: 'antigo', name: 'Antigo', createdAt: { toMillis: () => 100 } },
]
const ids = (list) => list.map((item) => item.id)

test('sem escolha, o primeiro cadastrado fica na frente e nada é pré-selecionado', () => {
  expect(ids(orderCards(cards))).toEqual(['antigo', 'novo', 'parado'])
  expect(chosenCardId(cards)).toBe('')
  expect(chosenCardId([])).toBe('')
})

test('vale a última escolha; cartão inativo nunca é o principal', () => {
  const chosen = cards.map((card) => ({ ...card, defaultAt: { novo: 5, antigo: 4 }[card.id] ?? 9 }))
  expect(ids(orderCards(chosen))).toEqual(['novo', 'antigo', 'parado'])
  expect(chosenCardId(chosen)).toBe('novo')
})

test('na carteira, os cartões de outras pessoas vêm depois dos meus', () => {
  const blocks = [{ id: 'outros' }, { id: 'novo' }, { id: 'removido' }, { id: 'antigo' }]
  expect(ids(orderWallet(blocks, cards))).toEqual(['antigo', 'novo', 'outros', 'removido'])
})

test('formulário mostra os ativos e mantém o cartão da compra, mesmo inativo ou removido', () => {
  const cards = [
    { id: 'a', name: 'Nubank' },
    { id: 'b', name: 'Antigo', active: false },
  ]
  expect(cardsForForm(cards, 'a').options.map(({ id }) => id)).toEqual(['a'])
  expect(cardsForForm(cards, 'b').options.map(({ id }) => id)).toEqual(['a', 'b'])
  expect(cardsForForm(cards, 'x').selected).toBeUndefined()
  expect(cardsForForm(cards, 'x', { cardId: 'x', cardName: 'Inter' }).selected).toMatchObject({
    name: 'Inter',
    active: false,
  })
})
