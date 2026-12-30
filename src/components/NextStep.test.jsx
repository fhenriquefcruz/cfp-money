import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import NextStep from './NextStep'

const show = (signals) =>
  render(
    <MemoryRouter>
      <NextStep transactions={[{ id: 'compra' }]} goals={[{ id: 'carro' }]} {...signals} />
    </MemoryRouter>,
  )

test('mostra só o primeiro passo e revela os outros com um toque', () => {
  show({
    paymentSummary: { overdueCount: 1, overdueAmount: 100 },
    budgetAlerts: [
      {
        pct: 130,
        spent: 650,
        budget: { categoryId: 'food', amount: 500 },
        cat: { name: 'Mercado' },
      },
    ],
  })

  expect(screen.getByRole('region', { name: 'Próximo passo' })).toHaveTextContent(
    'Regularize pagamentos atrasados.',
  )
  expect(screen.queryByRole('link', { name: 'Revisar orçamento' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Ver mais 1' }))
  expect(screen.getByRole('link', { name: 'Revisar orçamento' })).toHaveAttribute(
    'href',
    '/budgets',
  )
})

test('some quando não há nada a fazer', () => {
  const { container } = show()
  expect(container).toBeEmptyDOMElement()
})

test('não aconselha enquanto carrega nem em conta vazia', () => {
  const overdue = { paymentSummary: { overdueCount: 1, overdueAmount: 100 } }
  expect(show({ ...overdue, loading: true }).container).toBeEmptyDOMElement()
  expect(show({ transactions: [], goals: [] }).container).toBeEmptyDOMElement()
})

test('o maior alerta de limite sempre entra, porque o Início só repete os outros', () => {
  show({
    paymentSummary: {
      overdueCount: 1,
      overdueAmount: 10,
      dueNext7DaysCount: 1,
      dueNext7DaysAmount: 5,
    },
    balance: -50,
    budgetAlerts: [
      {
        pct: 100,
        spent: 500,
        budget: { categoryId: 'food', amount: 500 },
        cat: { name: 'Mercado' },
      },
    ],
    goals: [],
  })
  expect(screen.getByText(/Mercado chegou ao limite/)).toBeInTheDocument()
})
