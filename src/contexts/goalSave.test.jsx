import React from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getGoals: vi.fn(), addGoal: vi.fn() }))
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: { uid: 'alice' } }) }))
vi.mock('./CreditCardsContext', () => ({}))
vi.mock('../services/notificationService', () => ({}))
vi.mock('../repositories/appRepository', () => ({
  getGoals: mocks.getGoals,
  addGoal: mocks.addGoal,
}))

import { GoalsProvider, NotificationsProvider, useGoals, useNotifications } from './AppContext'

async function renderGoals() {
  const captured = {}
  const Capture = () => {
    Object.assign(captured, useGoals(), {
      messages: useNotifications().notifications.map(({ message }) => message),
    })
    return null
  }
  render(
    <NotificationsProvider>
      <GoalsProvider userId="alice">
        <Capture />
      </GoalsProvider>
    </NotificationsProvider>,
  )
  await waitFor(() => expect(captured.goals).toEqual([]))
  return captured
}

test('meta salva não vira erro quando só a releitura da lista falha', async () => {
  mocks.getGoals.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('sem rede'))
  mocks.addGoal.mockResolvedValueOnce('nova')
  const context = await renderGoals()
  await act(() => context.createGoal({ name: 'Viagem' }))
  expect(context.messages).toEqual(['Meta criada!'])
})

test('falha ao salvar a meta chega a quem chamou, sem aviso repetido', async () => {
  mocks.getGoals.mockResolvedValueOnce([])
  mocks.addGoal.mockRejectedValueOnce(new Error('sem rede'))
  const context = await renderGoals()
  await expect(context.createGoal({ name: 'Viagem' })).rejects.toThrow('sem rede')
  expect(context.messages).toEqual([])
})
