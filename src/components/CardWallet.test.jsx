import React, { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import CardWallet from './CardWallet'
import CreditCardForm from './CreditCardForm'

const block = (id, name, remaining = 0, total = remaining) => ({
  id,
  remaining,
  total,
  invoice: { card: { id, name, last4: '1029' } },
})

function Wallet({ blocks }) {
  const [selected, setSelected] = useState(blocks[0].id)
  return (
    <CardWallet
      blocks={blocks}
      selectedId={selected}
      mainId={blocks[0].id}
      onSelect={setSelected}
    />
  )
}

test('o principal abre na frente e tocar em outro o traz, com o foco junto', () => {
  render(<Wallet blocks={[block('a', 'Elo Nanquim', 20), block('b', 'Nubank', 0, 312)]} />)
  const front = screen.getByRole('button', { name: /Elo Nanquim/ })
  expect(front).toHaveAttribute('aria-pressed', 'true')
  expect(front).toHaveTextContent('Principal')
  expect(front).toHaveTextContent('20,00')

  fireEvent.click(screen.getByRole('button', { name: /Nubank/ }))
  const next = screen.getByRole('button', { name: /Nubank/ })
  expect(next).toHaveAttribute('aria-pressed', 'true')
  expect(next).toHaveTextContent('Tudo pago')
  expect(next).toHaveFocus()
})

test('muitos cartões ficam recolhidos até a pessoa pedir', () => {
  render(<Wallet blocks={['a', 'b', 'c', 'd', 'e', 'f'].map((id) => block(id, `Cartão ${id}`))} />)
  const wallet = screen.getByRole('region', { name: 'Meus cartões' })
  expect(within(wallet).getAllByRole('listitem')).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: 'Mais 2 cartões' }))
  expect(within(wallet).getAllByRole('listitem')).toHaveLength(6)
})

test('basta o nome para cadastrar; final e dia são conferidos quando preenchidos', () => {
  const onSave = vi.fn()
  const { container } = render(<CreditCardForm onSave={onSave} onCancel={vi.fn()} />)
  const save = screen.getByRole('button', { name: 'Salvar cartão' })

  fireEvent.click(save)
  expect(screen.getByText(/Dê um nome ao cartão/)).toBeVisible()

  fireEvent.change(screen.getByLabelText('Nome do cartão'), { target: { value: 'meu inter' } })
  expect(container.querySelector('[data-brand="inter"]')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Final do cartão, dia e limite' }))
  fireEvent.change(screen.getByLabelText('Últimos 4 números'), { target: { value: '12' } })
  fireEvent.click(save)
  expect(screen.getByText('Faltam números: são 4.')).toBeVisible()
  expect(onSave).not.toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText('Últimos 4 números'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Limite'), { target: { value: '500000' } })
  fireEvent.click(save)
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'meu inter', dueDay: null, closingDay: null, limit: 5000 }),
  )
})
