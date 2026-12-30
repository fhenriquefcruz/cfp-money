import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import MonthEvolution from './MonthEvolution'

const NAMES = ['julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const months = NAMES.map((name, index) => ({
  monthKey: `2026-${String(index + 7).padStart(2, '0')}`,
  month: name.slice(0, 3),
  fullMonth: `${name} de 2026`,
  income: 1000,
  expenses: 500 + index * 200,
  balance: 500 - index * 200,
}))

const show = (data = months, monthCount = 6) =>
  render(
    <MemoryRouter>
      <MonthEvolution getMonths={() => data} monthCount={monthCount} />
    </MemoryRouter>,
  )

test('abre no último mês e lê os valores sem depender da cor', () => {
  show()
  const last = screen.getByRole('button', { name: /^dezembro de 2026/ })
  expect(last).toHaveAttribute('aria-pressed', 'true')
  expect(last).toHaveAccessibleName(
    /recebeu R\$\s1\.000,00, gastou R\$\s1\.500,00, faltou R\$\s500,00\. Pior mês/,
  )
  expect(screen.getByText(/200,00 a mais em gastos que no mês anterior/)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /Gasto médio de R\$\s1\.000,00/ })).toBeInTheDocument()
})

test('as setas do teclado e os botões andam pelos meses', () => {
  show()
  const press = (name, key) => fireEvent.keyDown(screen.getByRole('button', { name }), { key })
  press(/^dezembro/, 'ArrowLeft')
  expect(screen.getByRole('button', { name: /^novembro/ })).toHaveFocus()
  press(/^novembro/, 'Home')
  expect(screen.getByRole('button', { name: /^julho/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Ver o mês anterior no gráfico' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Ver o mês seguinte no gráfico' }))
  expect(screen.getByRole('link', { name: 'Ver lançamentos' })).toHaveAttribute(
    'href',
    '/transactions?month=2026-08',
  )
})

test('o primeiro mês da faixa também se compara, e o gráfico segue o mês do topo', () => {
  const before = { ...months[0], monthKey: '2026-06', fullMonth: 'junho de 2026', expenses: 400 }
  const view = (data) => (
    <MemoryRouter>
      <MonthEvolution getMonths={(count) => data.slice(-count)} monthCount={7} />
    </MemoryRouter>
  )
  const { rerender } = render(view([before, ...months]))
  expect(screen.getAllByRole('button', { name: /recebeu/ })).toHaveLength(6)
  fireEvent.click(screen.getByRole('button', { name: /^julho/ }))
  expect(screen.getByText(/100,00 a mais em gastos/)).toBeInTheDocument()

  rerender(view([before, ...months.slice(0, 5)]))
  expect(screen.getByRole('button', { name: /^novembro/ })).toHaveAttribute('aria-pressed', 'true')
})

test('períodos maiores só abrem quando há meses para mostrar', () => {
  show(months, 7)
  expect(screen.getByRole('button', { name: '12 meses' })).toBeEnabled()
  expect(screen.getByRole('button', { name: '24 meses' })).toBeDisabled()
})

test('mês sem nada não quebra o gráfico', () => {
  show([{ ...months[0], income: 0, expenses: 0, balance: 0 }], 0)
  expect(screen.getByRole('heading', { name: /Receitas e despesas mês a mês/ })).toBeVisible()
})
