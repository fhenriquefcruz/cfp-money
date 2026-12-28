import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { buildMonthlyBudgetOverview } from '../domain/budgetPeriods'
import Budgets from './Budgets'

const appMocks = vi.hoisted(() => ({
  saveBudget: vi.fn(),
  removeBudget: vi.fn(),
}))

vi.mock('../contexts/AppContext', () => ({
  useTransactions: () => ({
    transactions: [
      {
        id: 'uber-fuel',
        type: 'expense',
        amount: 150,
        description: 'Uber centro',
        categoryId: 'fuel',
        categoryName: 'Combustível',
        date: '2026-09-10',
      },
      {
        id: 'leisure',
        type: 'expense',
        amount: 50,
        description: 'Cinema',
        categoryId: 'leisure',
        categoryName: 'Lazer',
        date: '2026-09-11',
      },
    ],
  }),
  useBudgets: () => ({
    budgets: [{ id: 'budget-fuel', categoryId: 'fuel', amount: 100, monthKey: '2026-09' }],
    saveBudget: appMocks.saveBudget,
    removeBudget: appMocks.removeBudget,
  }),
  useCategories: () => ({
    categories: [
      { id: 'fuel', name: 'Combustível', type: 'expense', icon: '⛽', color: '#f59e0b' },
      {
        id: 'ride',
        name: 'Transporte por aplicativo',
        type: 'expense',
        icon: '🚕',
        color: '#3b82f6',
      },
      { id: 'leisure', name: 'Lazer', type: 'expense', icon: '🎬', color: '#8b5cf6' },
    ],
  }),
}))

function renderBudgets() {
  render(
    <MemoryRouter initialEntries={['/budgets?month=2026-09']}>
      <Budgets />
    </MemoryRouter>,
  )
}

describe('Budgets auditability', () => {
  it('distingue gasto orçado, gasto sem limite e excedente', () => {
    renderBudgets()

    expect(screen.getByText('Gasto nos limites')).toBeInTheDocument()
    expect(screen.getByText(/Total do mês .* sem limite definido/)).toBeInTheDocument()
    expect(screen.getByText(/^Combustível passou .* do limite$/)).toBeInTheDocument()
    expect(screen.getByText('Passou')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /Combustível|uso do limite/i })).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
  })

  it('permite abrir os lançamentos que compõem cada categoria', () => {
    renderBudgets()

    fireEvent.click(screen.getByRole('button', { name: 'Combustível' }))
    const links = screen.getAllByRole('link', { name: /ver lançamentos/i })
    expect(
      links.some(
        (link) => link.getAttribute('href') === '/transactions?category=fuel&month=2026-09',
      ),
    ).toBe(true)
    expect(
      links.some(
        (link) => link.getAttribute('href') === '/transactions?category=leisure&month=2026-09',
      ),
    ).toBe(true)
  })

  it('gastar exatamente o limite não é estouro, mesmo com soma de centavos', () => {
    const cents = [33.1, 66.2, 0.1, 0.2].map((amount) => ({
      type: 'expense',
      categoryId: 'food',
      amount,
      date: '2026-09-05',
    }))
    const overview = buildMonthlyBudgetOverview({
      budgets: [{ categoryId: 'food', amount: 99.6, monthKey: '2026-09' }],
      transactions: cents,
      monthKey: '2026-09',
      currentMonthKey: '2026-09',
    })
    expect(overview.totalExceeded).toBe(0)
    expect(overview.items[0].percent).toBe(100)
  })

  it('mantém o limite vigente sem exigir cópia mensal', () => {
    renderBudgets()

    expect(screen.queryByRole('button', { name: /Copiar/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Definir limite' }))
    expect(screen.getByText(/continua nos meses seguintes até você/i)).toBeInTheDocument()
  })

  it('avisa quando uma classificação suspeita pode distorcer o orçamento', () => {
    renderBudgets()

    expect(screen.getByText(/para\s+conferir/i)).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /Revisar agora/i })).toHaveAttribute(
      'href',
      '/transactions?month=2026-09&review=categories',
    )
  })
})
