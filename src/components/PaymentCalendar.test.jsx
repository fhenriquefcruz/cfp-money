import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import PaymentCalendar from './PaymentCalendar'

const transaction = (id, extra) => ({ id, type: 'expense', amount: 50, ...extra })
const bill = (id, day, status, extra = {}) => ({
  id,
  name: id,
  amount: 50,
  date: day ? `2026-02-${day}` : '',
  status,
  transaction: transaction(id, { paymentStatus: status }),
  ...extra,
})

const show = (bills, onPay = vi.fn()) => {
  const view = (list) => (
    <MemoryRouter>
      <PaymentCalendar bills={list} month="2026-02" onPay={onPay} />
    </MemoryRouter>
  )
  const { rerender } = render(view(bills))
  return { onPay, update: (list) => rerender(view(list)) }
}

test('abre no atraso, troca de dia com um toque e diz o estado sem depender da cor', () => {
  show([
    bill('Luz', '05', 'overdue'),
    bill('Água', '05', 'paid'),
    bill('Internet', '20', 'pending'),
  ])

  const first = screen.getByRole('button', {
    name: /^Dia 5: 2 contas, R\$\s100,00, 1 em atraso, 1 paga$/,
  })
  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(within(screen.getByRole('region', { name: 'Dia 5' })).getByText('Luz')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: /^Dia 20: 1 conta/ }))
  expect(screen.getByRole('region', { name: 'Dia 20' })).toHaveTextContent('Internet')
})

test('marcar como paga não faz a folhinha pular para outro dia', async () => {
  const { onPay, update } = show([bill('Luz', '05', 'overdue'), bill('Gás', '06', 'overdue')])
  fireEvent.click(screen.getByRole('button', { name: 'Marcar Luz como paga' }))
  expect(onPay).toHaveBeenCalledWith(expect.objectContaining({ id: 'Luz' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Marcar Luz como paga' })).toBeEnabled(),
  )

  update([bill('Luz', '05', 'paid'), bill('Gás', '06', 'overdue')])
  expect(screen.getByRole('region', { name: 'Dia 5' })).toHaveTextContent('Luz')
  expect(screen.queryByRole('button', { name: 'Marcar Luz como paga' })).not.toBeInTheDocument()
})

test('a conta paga fica no lugar, com o foco na lista, e um segundo toque não paga a seguinte', async () => {
  const { onPay, update } = show([bill('Luz', '10', 'overdue'), bill('Gás', '10', 'overdue')])
  const button = screen.getByRole('button', { name: 'Marcar Luz como paga' })
  button.focus()
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'false'))
  expect(onPay).toHaveBeenCalledTimes(1)

  update([bill('Luz', '10', 'paid'), bill('Gás', '10', 'overdue')])
  const list = screen.getByRole('region', { name: 'Dia 10' })
  expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Luz')
  expect(list).toHaveFocus()
})

test('fatura leva para a tela dela e conta sem dia aparece à parte', () => {
  show([
    bill('Fatura Nubank', '', 'pending', { transaction: undefined, cardId: 'nu' }),
    ...['a', 'b', 'c', 'd', 'e'].map((id) => bill(id, '10', 'paid')),
  ])
  const undated = screen.getByRole('region', { name: 'Sem dia definido' })
  expect(within(undated).getByRole('link', { name: 'Ver fatura' })).toHaveAttribute(
    'href',
    '/transactions?view=cards&card=nu&month=2026-02',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Ver mais 2 contas' }))
  expect(
    within(screen.getByRole('region', { name: 'Dia 10' })).getAllByRole('listitem'),
  ).toHaveLength(5)
})

test('sem contas, mostra só os dias', () => {
  show([])
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.getByText('28')).toBeInTheDocument()
})
