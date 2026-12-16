import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import Accounts from './Accounts'

const mocks = vi.hoisted(() => ({
  getAccounts: vi.fn(),
  addAccount: vi.fn(),
  updateAccount: vi.fn(),
  archiveAccount: vi.fn(),
}))
vi.mock('../repositories/appRepository', () => mocks)
vi.mock('../e2e/runtime', () => ({ E2E_MODE: false }))
const initial = {
  id: 'account-1',
  name: 'Banco fictício',
  type: 'bank',
  institution: 'Instituição teste',
  color: '#3478c9',
  icon: 'landmark',
  initialBalanceCents: 10001,
  archived: false,
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.getAccounts.mockResolvedValue([initial])
  mocks.addAccount.mockImplementation(async (_uid, fields) => ({
    ...fields,
    id: 'account-2',
    archived: false,
  }))
  mocks.updateAccount.mockResolvedValue(undefined)
  mocks.archiveAccount.mockResolvedValue(undefined)
})

test('exibe aviso e cria conta com saldo em centavos', async () => {
  render(<Accounts userId="alice" />)
  expect(await screen.findByRole('article', { name: 'Conta Banco fictício' })).toBeVisible()
  expect(screen.getByText(/não é uma consulta bancária em tempo real/i)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }))
  const dialog = screen.getByRole('dialog', { name: 'Nova conta' })
  fireEvent.change(within(dialog).getByLabelText('Nome da conta'), {
    target: { value: 'Corretora fictícia' },
  })
  fireEvent.change(within(dialog).getByLabelText('Tipo de conta'), { target: { value: 'broker' } })
  fireEvent.change(within(dialog).getByLabelText('Instituição'), {
    target: { value: 'Instituição exemplo' },
  })
  fireEvent.change(within(dialog).getByLabelText('Saldo inicial (R$)'), {
    target: { value: '12,34' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Criar conta' }))
  expect(await screen.findByRole('article', { name: 'Conta Corretora fictícia' })).toBeVisible()
  expect(mocks.addAccount).toHaveBeenCalledWith(
    'alice',
    expect.objectContaining({ initialBalanceCents: 1234, type: 'broker' }),
  )
})
test('edita e arquiva com confirmação, preservando o registro', async () => {
  render(<Accounts userId="alice" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Editar Banco fictício' }))
  const dialog = screen.getByRole('dialog', { name: 'Editar conta' })
  fireEvent.change(within(dialog).getByLabelText('Nome da conta'), {
    target: { value: 'Banco editado' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Arquivar Banco editado' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(mocks.archiveAccount).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Arquivar Banco editado' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar arquivamento' }))
  const archived = screen.getByRole('region', { name: 'Contas arquivadas' })
  expect(
    await within(archived).findByRole('article', { name: 'Conta Banco editado' }),
  ).toBeVisible()
  expect(mocks.archiveAccount).toHaveBeenCalledWith('alice', 'account-1')
  expect(screen.queryByRole('button', { name: 'Editar Banco editado' })).not.toBeInTheDocument()
})
test('falha de leitura não se apresenta como lista vazia; permite retry', async () => {
  mocks.getAccounts.mockRejectedValueOnce(new Error('offline'))
  render(<Accounts userId="alice" />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar')
  expect(screen.getByRole('button', { name: 'Nova conta' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByRole('article', { name: 'Conta Banco fictício' })).toBeVisible()
})
test('troca de UID não mantém dados da conta anterior', async () => {
  const { rerender } = render(<Accounts userId="alice" />)
  expect(await screen.findByRole('article', { name: 'Conta Banco fictício' })).toBeVisible()
  mocks.getAccounts.mockResolvedValue([])
  rerender(<Accounts userId="bob" />)
  expect(screen.queryByRole('article', { name: 'Conta Banco fictício' })).not.toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByText('Nenhuma conta ativa. Cadastre sua primeira conta.')).toBeVisible(),
  )
  expect(mocks.getAccounts).toHaveBeenLastCalledWith('bob')
})
