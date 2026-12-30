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
  expect(
    within(wallet)
      .getAllByRole('listitem')
      .map((item) => item.textContent.slice(0, 8)),
  ).toEqual(['Cartão d', 'Cartão c', 'Cartão b', 'Cartão a'])
  fireEvent.click(screen.getByRole('button', { name: 'Mais 2 cartões' }))
  expect(within(wallet).getAllByRole('listitem')).toHaveLength(6)
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar menos' }))
  expect(within(wallet).getAllByRole('listitem')).toHaveLength(4)
})

test('basta o nome para cadastrar; final e dia são conferidos quando preenchidos', () => {
  const onSave = vi.fn()
  const { container } = render(<CreditCardForm card={null} onSave={onSave} onCancel={vi.fn()} />)
  const save = screen.getByRole('button', { name: 'Salvar cartão' })

  fireEvent.click(save)
  expect(screen.getByText(/Dê um nome ao cartão/)).toBeVisible()

  fireEvent.change(screen.getByLabelText('Nome do cartão'), { target: { value: 'meu inter' } })
  expect(container.querySelector('[data-brand="inter"]')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Mais dados do cartão (opcional)' }))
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

test('Enter salva, e o dia novo de um cartão antigo não troca o dia das faturas dele', () => {
  const onSave = vi.fn()
  const card = { id: 'a', name: 'Antigo', closingDay: 5, dueDay: 12 }
  render(<CreditCardForm card={card} onSave={onSave} onCancel={vi.fn()} />)
  const day = screen.getByLabelText('Dia do pagamento')
  expect(day).toHaveValue('12')
  fireEvent.change(day, { target: { value: '20' } })
  fireEvent.keyDown(day, { key: 'Enter' })
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ closingDay: 5, dueDay: 12, payDay: 20 }),
  )
})

test('os 6 primeiros números escolhem a bandeira e não são salvos', () => {
  const onSave = vi.fn()
  render(<CreditCardForm card={{ id: 'a', name: 'Inter' }} onSave={onSave} onCancel={vi.fn()} />)
  const digits = screen.getByLabelText('6 primeiros números')
  const network = screen.getByLabelText('Bandeira')

  fireEvent.change(digits, { target: { value: '4111 1111 1111 1111' } })
  expect(digits).toHaveValue('411111')
  expect(network).toHaveValue('visa')
  expect(screen.getByRole('status')).toHaveTextContent('Parece ser Visa')

  fireEvent.change(digits, { target: { value: '999999' } })
  expect(network).toHaveValue('')
  expect(screen.getByRole('status')).toHaveTextContent('Não reconhecemos')

  fireEvent.change(digits, { target: { value: '411111' } })
  fireEvent.change(network, { target: { value: 'elo' } })
  expect(screen.getByRole('status')).toHaveTextContent('Não ficam salvos')
  fireEvent.change(digits, { target: { value: '4111 111' } })
  expect(network).toHaveValue('elo')
  fireEvent.change(digits, { target: { value: '555555' } })
  expect(network).toHaveValue('mastercard')
  fireEvent.change(digits, { target: { value: '' } })
  expect(network).toHaveValue('elo')
  fireEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }))
  expect(onSave.mock.calls[0][0].network).toBe('elo')
  expect(JSON.stringify(onSave.mock.calls[0][0])).not.toContain('411111')
})
