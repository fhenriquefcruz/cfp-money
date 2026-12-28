import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import PrioritiesSection from './PrioritiesSection'

const show = (signals) =>
  render(
    <MemoryRouter>
      <PrioritiesSection transactions={[]} goals={[{ id: 'carro' }]} {...signals} />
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
