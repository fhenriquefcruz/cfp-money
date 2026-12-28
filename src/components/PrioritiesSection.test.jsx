import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import PrioritiesSection from './PrioritiesSection'

const show = (signals) =>
  render(
    <MemoryRouter>
      <PrioritiesSection transactions={[{ id: 'compra' }]} goals={[{ id: 'carro' }]} {...signals} />
    </MemoryRouter>,
  )

test('resume a primeira prioridade e leva cada uma ao lugar certo', () => {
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

  expect(screen.getByRole('button')).toHaveTextContent('Regularize pagamentos atrasados e mais 1')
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
  expect(screen.getByText('Mercado chegou ao limite')).toBeInTheDocument()
})
