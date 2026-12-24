import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import Investments from './Investments'

const repository = vi.hoisted(() => ({
  getInvestments: vi.fn(),
  addInvestment: vi.fn(),
  updateInvestment: vi.fn(),
  deleteInvestment: vi.fn(),
}))
vi.mock('../repositories/appRepository', () => repository)
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'alice' } }) }))
vi.mock('../e2e/runtime', () => ({ E2E_MODE: false }))

const cdb = {
  id: 'i1',
  name: 'CDB fictício',
  kind: 'fixed_income',
  institution: 'Banco teste',
  investedCents: 100_000,
  currentCents: 110_000,
  valuedAt: '2026-01-02',
  maturityDate: null,
  revision: 3,
}
const card = () => screen.findByRole('article', { name: 'Investimento CDB fictício' })
const fill = (dialog, label, value) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })

beforeEach(() => {
  vi.resetAllMocks()
  repository.getInvestments.mockResolvedValue([cdb])
  repository.updateInvestment.mockImplementation(async (_uid, _id, revision, changes) => ({
    ...changes,
    revision: revision + 1,
  }))
})

test('mostra valor atual, rentabilidade e alerta de valor antigo', async () => {
  render(<Investments />)
  const article = await card()
  expect(article).toHaveTextContent(/R\$\s*1\.100,00/)
  expect(article).toHaveTextContent(/\+R\$\s*100,00 \(\+10%\)/)
  expect(article).toHaveTextContent(/Valor informado há \d+ dias/)
})

test('cadastra usando o valor aplicado quando o atual fica em branco', async () => {
  repository.getInvestments.mockResolvedValue([])
  repository.addInvestment.mockImplementation(async (_uid, fields) => ({
    ...fields,
    id: 'n',
    revision: 0,
  }))
  render(<Investments />)
  expect(await screen.findByText('Nenhum investimento cadastrado')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Novo investimento' }))
  const dialog = screen.getByRole('dialog', { name: 'Novo investimento' })
  fill(dialog, 'Nome', 'Tesouro fictício')
  fill(dialog, 'Valor aplicado (R$)', '1.500,00')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

  await waitFor(() =>
    expect(repository.addInvestment).toHaveBeenCalledWith(
      'alice',
      expect.objectContaining({ investedCents: 150_000, currentCents: 150_000 }),
    ),
  )
})

test('aporte envia a revisão atual e atualiza os dois valores', async () => {
  render(<Investments />)
  fireEvent.click(within(await card()).getByRole('button', { name: /Movimentar/ }))
  const dialog = screen.getByRole('dialog', { name: 'Movimentar CDB fictício' })
  fill(dialog, 'O que aconteceu?', 'contribution')
  fill(dialog, 'Valor do aporte (R$)', '50,00')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))

  await waitFor(() =>
    expect(repository.updateInvestment).toHaveBeenCalledWith('alice', 'i1', 3, {
      investedCents: 105_000,
      currentCents: 115_000,
    }),
  )
})

test('conflito mantém o formulário aberto, e fechar recarrega os valores', async () => {
  repository.updateInvestment.mockRejectedValue(
    Object.assign(new Error(), { userMessage: 'Este investimento mudou em outro aparelho.' }),
  )
  render(<Investments />)
  fireEvent.click(within(await card()).getByRole('button', { name: /Movimentar/ }))
  const dialog = screen.getByRole('dialog')
  fill(dialog, 'Valor atual (R$)', '1200')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('outro aparelho')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(repository.getInvestments).toHaveBeenCalledTimes(2))
})

test('falha de leitura não aparece como carteira vazia', async () => {
  repository.getInvestments.mockRejectedValueOnce(new Error('offline'))
  render(<Investments />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar')
  expect(screen.queryByText('Nenhum investimento cadastrado')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await card()).toBeVisible()
})
