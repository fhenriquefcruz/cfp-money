import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import Goals from './Goals'

const api = vi.hoisted(() => ({ createGoal: vi.fn(), createTransaction: vi.fn() }))
const goals = [{ id: 'g1', name: 'Viagem', targetAmount: 1000, currentAmount: 0 }]

vi.mock('../contexts/AppContext', () => ({
  useNotifications: () => ({ showNotification: () => {} }),
  useGoals: () => ({ goals, createGoal: api.createGoal, editGoal: vi.fn(), removeGoal: vi.fn() }),
  useTransactions: () => ({ transactions: [], createTransaction: api.createTransaction }),
}))

beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()))

const fill = (dialog, label, value) => {
  const input = within(dialog).getByLabelText(label)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
  return input
}

test('nova meta diz o que falta, aceita o valor como a pessoa escreve e avisa se falhar', async () => {
  render(<Goals />)
  fireEvent.click(screen.getAllByRole('button', { name: /Nova meta/ })[0])
  const dialog = screen.getByRole('dialog', { name: 'Nova meta' })
  const save = within(dialog).getByRole('button', { name: 'Criar meta' })

  fireEvent.click(save)
  expect(within(dialog).getByText('Dê um nome à meta.')).toBeInTheDocument()
  expect(within(dialog).getByText('Escreva um valor, como 500 ou 1.234,56.')).toBeInTheDocument()
  expect(api.createGoal).not.toHaveBeenCalled()

  fill(dialog, 'Nome da meta', 'Reserva')
  expect(fill(dialog, 'Quanto você quer juntar? (R$)', 'R$ 10.000')).toHaveValue('10.000,00')
  expect(within(dialog).queryByLabelText(/já tem guardado/)).not.toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Já tenho uma parte guardada' }))
  fill(dialog, 'Quanto já tem guardado? (R$)', '1500.5')

  api.createGoal.mockRejectedValueOnce(new Error('sem rede'))
  fireEvent.click(save)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível salvar')

  fireEvent.click(save)
  await waitFor(() => expect(dialog).not.toBeInTheDocument())
  expect(api.createGoal).toHaveBeenLastCalledWith(
    expect.objectContaining({ name: 'Reserva', targetAmount: 10000, currentAmount: 1500.5 }),
  )
  expect(api.createGoal.mock.lastCall[0]).not.toHaveProperty('hasSavings')
})
