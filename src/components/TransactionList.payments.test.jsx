import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  commit: vi.fn(),
  notify: vi.fn(),
  transactions: [],
  user: { uid: 'alice' },
}))

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }))
vi.mock('../contexts/AccountsContext', () => ({ useAccounts: () => ({ accounts: [] }) }))
vi.mock('../contexts/AppContext', () => ({
  useTransactions: () => ({
    transactions: mocks.transactions,
    commitPaymentStatusOperation: mocks.commit,
  }),
  useNotifications: () => ({ showNotification: mocks.notify }),
  useCategories: () => ({ categories: [] }),
  useCreditCards: () => ({ creditCards: [] }),
  useInvoiceEvents: () => ({ invoiceEvents: [] }),
  useBudgets: () => ({ budgets: [] }),
  useGoals: () => ({ goals: [] }),
}))

import TransactionList from './TransactionList'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.commit.mockResolvedValue({})
  mocks.transactions = Array.from({ length: 7 }, (_, index) => ({
    id: `conta-${index}`,
    type: 'expense',
    amount: 10,
    date: '2026-12-01',
    description: `Conta ${index}`,
    paymentStatus: 'pending',
    isPaid: false,
  }))
  mocks.transactions[6].date = '2021-12-01'
  render(
    <MemoryRouter initialEntries={['/transactions?scope=all']}>
      <TransactionList />
    </MemoryRouter>,
  )
})

test('seleciona no máximo cinco pagamentos por ação', async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Selecionar 5 de 7' }))
  expect(screen.getByText('5 selecionadas')).toBeInTheDocument()

  const unchecked = screen
    .getAllByRole('checkbox', { name: /Selecionar Conta/ })
    .find((checkbox) => !checkbox.checked)
  fireEvent.click(unchecked)

  expect(screen.getByText('5 selecionadas')).toBeInTheDocument()
  expect(mocks.notify).toHaveBeenCalledWith('Selecione até 5 pagamentos por ação.', 'info')
})

test('repetir a ação em massa após erro envia as mesmas chaves', async () => {
  mocks.commit.mockRejectedValueOnce(new Error('unavailable'))
  fireEvent.click(screen.getByRole('button', { name: 'Selecionar 5 de 7' }))
  const pay = screen.getByRole('button', { name: 'Marcar como pagas' })

  fireEvent.click(pay)
  await waitFor(() => expect(pay).toBeEnabled())
  fireEvent.click(pay)
  const undo = await screen.findByRole('button', { name: 'Desfazer última ação' })

  const [[first], [second]] = mocks.commit.mock.calls
  expect(second).toBe(first)
  expect(new Set(first.changes.map(({ key }) => key)).size).toBe(5)

  fireEvent.click(undo)
  await waitFor(() => expect(mocks.commit).toHaveBeenCalledTimes(3))
  expect(mocks.commit.mock.calls[2][0].changes.map(({ undoOf }) => undoOf)).toEqual(
    first.changes.map(({ key }) => key),
  )
})

test('dias de outros anos mostram o ano', () => {
  expect(screen.getByText('Quarta-feira, 2021')).toBeInTheDocument()
})
