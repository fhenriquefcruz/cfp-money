const plain = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// A pessoa escreve o nome do jeito dela; a cor sai do nome. A versão Black vale mais que o banco.
const BRANDS = [
  ['black', /nanquim|black|infinite|\bc6\b/],
  ['nubank', /nubank|\bnu\b|roxinho|ultravioleta/],
  ['inter', /\binter\b/],
  ['itau', /\bitau/],
  ['santander', /santander/],
  ['bradesco', /bradesco/],
  ['bb', /banco do brasil|ourocard|\bbb\b/],
  ['caixa', /\bcaixa\b/],
  ['mercadopago', /mercado ?pago/],
]

export const cardBrand = (name) =>
  BRANDS.find(([, pattern]) => pattern.test(plain(name)))?.[0] || 'other'

// Cadastro sem data é dos antigos: vem antes dos novos.
const createdAt = ({ createdAt: value }) => value?.toMillis?.() ?? (Date.parse(value) || 0)

// O principal é o último que a pessoa escolheu; sem escolha, o primeiro cadastrado.
export function orderCards(cards = []) {
  const usable = (card) => Number(card.active !== false)
  return [...cards].sort(
    (first, second) =>
      usable(second) - usable(first) ||
      (Number(second.defaultAt) || 0) - (Number(first.defaultAt) || 0) ||
      createdAt(first) - createdAt(second) ||
      String(first.name).localeCompare(String(second.name), 'pt-BR'),
  )
}

export const chosenCardId = (cards = []) => {
  const [first] = orderCards(cards)
  return first?.defaultAt && first.active !== false ? first.id : ''
}

// Cartões de outras pessoas e cartões removidos vêm depois dos meus, na ordem em que já estavam.
export function orderWallet(blocks = [], cards = []) {
  const position = new Map(orderCards(cards).map((card, index) => [card.id, index]))
  const place = (block) => position.get(block.id) ?? position.size
  return [...blocks].sort((first, second) => place(first) - place(second))
}

// Opções do formulário: os cartões ativos e o da própria compra, mesmo inativo ou já removido.
export function cardsForForm(cards = [], cardId = '', transaction = null) {
  const active = cards.filter((card) => card.active !== false)
  let selected = cards.find((card) => card.id === cardId)
  if (!selected && cardId && cardId === transaction?.cardId) {
    selected = {
      id: transaction.cardId,
      name: transaction.cardName || 'Cartão removido',
      last4: transaction.cardLast4,
      closingDay: transaction.cardClosingDay,
      dueDay: transaction.cardDueDay,
      active: false,
    }
  }
  return { selected, options: selected?.active === false ? [...active, selected] : active }
}
