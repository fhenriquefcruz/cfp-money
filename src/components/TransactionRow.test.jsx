import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import TransactionRow from './TransactionRow'

vi.mock('../contexts/AccountsContext', () => ({ useAccounts: () => ({ accounts: [] }) }))

const tx = {
  id: 'aluguel',
  type: 'expense',
  amount: 2500,
  date: '2026-12-07',
  description: 'Aluguel',
  notes: 'Pago ao proprietário',
  paymentStatus: 'pending',
  isPaid: false,
}

function renderRow(extra = {}) {
  const handlers = {
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onOpenAttachments: vi.fn(),
    onTogglePayment: vi.fn(),
    onPaymentSelect: vi.fn(),
  }
  render(
    <MemoryRouter>
      <TransactionRow
        tx={{ ...tx, ...extra }}
        cat={{ id: 'moradia', name: 'Moradia', color: '#5b3fa0' }}
        paymentState={{ status: 'pending' }}
        {...handlers}
      />
    </MemoryRouter>,
  )
  return handlers
}

test('fechada mostra o essencial; o toque abre e fecha os detalhes', () => {
  renderRow()
  const row = screen.getByRole('button', { name: 'Aluguel' })

  expect(row).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByText('Moradia')).toBeInTheDocument()
  expect(screen.getByText(/2\.500,00/)).toBeInTheDocument()
  expect(screen.queryByText(/Pago ao proprietário/)).not.toBeInTheDocument()

  fireEvent.click(row)
  expect(row).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByText(/Pago ao proprietário/)).toBeInTheDocument()

  fireEvent.click(row)
  expect(screen.queryByText(/Pago ao proprietário/)).not.toBeInTheDocument()
})

test('marcar como paga, selecionar e editar não abrem a linha', () => {
  const handlers = renderRow()

  fireEvent.click(screen.getByRole('button', { name: /Marcar como paga: Aluguel$/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Aluguel' }))
  fireEvent.click(screen.getByRole('button', { name: 'Editar transação Aluguel' }))

  expect(handlers.onTogglePayment).toHaveBeenCalledWith(tx)
  expect(handlers.onPaymentSelect).toHaveBeenCalledWith(tx)
  expect(handlers.onEdit).toHaveBeenCalledWith(tx)
  expect(screen.getByRole('button', { name: 'Aluguel' })).toHaveAttribute('aria-expanded', 'false')
})

test('mostra nos detalhes quando o lançamento veio do Muse', () => {
  renderRow({ origin: 'muse' })
  fireEvent.click(screen.getByRole('button', { name: 'Aluguel' }))
  expect(screen.getByText('Criado pelo Muse')).toBeInTheDocument()
})
