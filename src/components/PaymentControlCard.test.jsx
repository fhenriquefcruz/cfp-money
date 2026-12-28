import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import PaymentControlCard from './PaymentControlCard'

const summary = {
  totalAmount: 1500,
  committedAmount: 1500,
  paidAmount: 100,
  pendingAmount: 500,
  overdueAmount: 400,
  unknownAmount: 500,
  toPayAmount: 900,
  dueNext7DaysAmount: 200,

  totalCount: 5,
  paidCount: 1,
  pendingCount: 2,
  overdueCount: 1,
  unknownCount: 1,
  toPayCount: 3,
  dueNext7DaysCount: 1,

  progress: (100 / 1500) * 100,

  comparison: {
    previousCommittedAmount: 1200,
    committedDeltaAmount: 300,
    committedDeltaPercent: 25,
  },

  weekly: [],

  card: {
    totalAmount: 300,
    paidAmount: 0,
    pendingAmount: 300,
    overdueAmount: 0,
    dueNext7DaysAmount: 300,
    itemCount: 2,
    obligationCount: 1,
    paidCount: 0,
    pendingCount: 1,
    overdueCount: 0,
    dueNext7DaysCount: 1,
  },
}

function renderCard(overrides = {}) {
  render(
    <MemoryRouter>
      <PaymentControlCard
        summary={{
          ...summary,
          ...overrides,
        }}
      />
    </MemoryRouter>,
  )
}

describe('PaymentControlCard', () => {
  it('exibe as métricas centrais do controle de pagamentos', () => {
    renderCard()

    expect(screen.getByText('Total')).toBeInTheDocument()
    expect(screen.getByText('Pago')).toBeInTheDocument()
    expect(screen.getByText('A pagar')).toBeInTheDocument()
    expect(screen.getByText('Em atraso')).toBeInTheDocument()

    expect(screen.getByText(/próximos 7 dias/i)).toBeInTheDocument()
    expect(screen.getByText('Falta confirmar')).toBeInTheDocument()
  })

  it('mostra a comparação com o mês anterior', () => {
    renderCard()

    expect(screen.getByText(/25%/i)).toBeInTheDocument()
    expect(screen.getByText(/mês anterior/i)).toBeInTheDocument()
  })

  it('não trata itens desconhecidos como pendência confirmada', () => {
    renderCard()

    expect(screen.getByText('Falta confirmar')).toBeInTheDocument()
    expect(screen.getByText('A pagar').nextSibling).toHaveTextContent('900,00')
  })

  it('não exibe alerta de revisão quando não existem itens desconhecidos', () => {
    renderCard({
      unknownAmount: 0,
      unknownCount: 0,
    })

    expect(screen.queryByText(/confirmar/i)).not.toBeInTheDocument()
  })

  it('esconde valores zerados que contradizem as contas sem confirmação', () => {
    renderCard({ overdueAmount: 0, toPayAmount: 0 })

    expect(screen.queryByText('A pagar')).not.toBeInTheDocument()
    expect(screen.queryByText('Em atraso')).not.toBeInTheDocument()
  })

  it('o link abre os lançamentos do mês mostrado', () => {
    render(
      <MemoryRouter>
        <PaymentControlCard summary={summary} month="2026-11" />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Ver lançamentos e pagar' })).toHaveAttribute(
      'href',
      '/transactions?month=2026-11',
    )
  })

  it('com conta a pagar, o que falta confirmar continua na linha fechada', () => {
    localStorage.setItem('meu-real-resumo-contas', 'fechado')
    renderCard({ overdueAmount: 0 })
    localStorage.clear()

    const row = screen.getByRole('button', { name: /^Contas do mês/ })
    expect(row).toHaveTextContent(/900,00 a pagar/)
    expect(row).toHaveTextContent(/1 conta para confirmar/)
  })

  it.each([
    [{}, /400,00 em atraso/],
    [{ overdueAmount: 0 }, /900,00 a pagar/],
    [{ overdueAmount: 0, toPayAmount: 0 }, /1 conta para confirmar/],
    [{ overdueAmount: 0, toPayAmount: 0, unknownCount: 0 }, /Tudo pago/],
  ])('a linha de resumo mostra o que mais precisa de atenção: %o', (overrides, expected) => {
    renderCard(overrides)

    expect(screen.getByRole('button', { name: /^Contas do mês/ })).toHaveTextContent(expected)
  })
})
