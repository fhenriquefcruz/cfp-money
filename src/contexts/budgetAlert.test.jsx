import React from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  enqueue: vi.fn(async () => {}),
  publish: null,
  transactions: [],
  user: { uid: 'alice' },
}))

vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }))
vi.mock('../services/notificationService', () => ({ enqueueBudgetNotification: mocks.enqueue }))
vi.mock('../services/receiptCleanup', () => ({ resumeReceiptCleanup: vi.fn() }))
vi.mock('../repositories/appRepository', async () => {
  const { readFileSync } = await import('node:fs')
  const names = readFileSync('src/repositories/appRepository.js', 'utf8').match(/\w+(?=[,\s])/g)
  return {
    ...Object.fromEntries(names.map((name) => [name, vi.fn(async () => [])])),
    getBudgets: async () => [{ id: 'b', categoryId: 'casa', amount: 100 }],
    onTransactionsChange: (_uid, callback) => {
      mocks.publish = callback
      callback(mocks.transactions)
      return () => {}
    },
    // O Firestore publica a gravação local antes de confirmar a escrita.
    addTransaction: async (_uid, data) => {
      mocks.publish([...mocks.transactions, { ...data, id: 'nova' }])
      await new Promise((resolve) => setTimeout(resolve, 0))
      return 'nova'
    },
    addTransactionBatch: async (_uid, items) => {
      const ids = items.map((_, index) => `lote-${index}`)
      mocks.publish([
        ...mocks.transactions,
        ...items.map((item, index) => ({ ...item, id: ids[index] })),
      ])
      await new Promise((resolve) => setTimeout(resolve, 0))
      return ids
    },
  }
})

import {
  BudgetsProvider,
  NotificationsProvider,
  TransactionsProvider,
  useBudgets,
  useNotifications,
  useTransactions,
} from './AppContext'

const today = () => {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
const expense = (amount) => ({
  type: 'expense',
  amount,
  categoryId: 'casa',
  categoryName: 'Casa',
  date: today(),
})

async function renderContext() {
  const captured = {}
  const Capture = () => {
    Object.assign(captured, useTransactions(), {
      budgets: useBudgets().budgets,
      messages: useNotifications().notifications.map(({ message }) => message),
    })
    return null
  }
  render(
    <NotificationsProvider>
      <BudgetsProvider>
        <TransactionsProvider>
          <Capture />
        </TransactionsProvider>
      </BudgetsProvider>
    </NotificationsProvider>,
  )
  await waitFor(() => expect(captured.budgets).toHaveLength(1))
  return captured
}

beforeEach(() => {
  mocks.enqueue.mockClear()
  mocks.transactions = [{ ...expense(20), id: 'antiga' }]
})

test('criar uma despesa avisa o limite sem contar a nova duas vezes', async () => {
  const context = await renderContext()

  await act(() => context.createTransaction(expense(55)))

  await waitFor(() => expect(context.messages).toContain('75% do orçamento de Casa utilizado.'))
  expect(mocks.enqueue).toHaveBeenCalledTimes(1)
  expect(mocks.enqueue.mock.calls[0][1]).toMatchObject({ threshold: 70, spent: 75, limit: 100 })
})

test('editar troca o valor antigo pelo novo e avisa quando excede', async () => {
  const context = await renderContext()

  await act(() => context.editTransaction('antiga', expense(120)))

  await waitFor(() => expect(context.messages).toContain('Orçamento de Casa excedido (120%).'))
  expect(mocks.enqueue.mock.calls[0][1]).toMatchObject({ threshold: 'over', spent: 120 })
})

test('importar vários lançamentos gera um único alerta com o total', async () => {
  const context = await renderContext()

  await act(() => context.importTransactionBatch([expense(30), expense(30), expense(30)]))

  await waitFor(() => expect(context.messages).toContain('Orçamento de Casa excedido (110%).'))
  expect(mocks.enqueue).toHaveBeenCalledTimes(1)
})

test('gasto abaixo de 70% ou de outro mês não gera alerta', async () => {
  const context = await renderContext()

  await act(async () => {
    await context.createTransaction(expense(30))
    await context.createTransaction({ ...expense(500), date: '2020-01-10' })
  })
  await new Promise((resolve) => setTimeout(resolve, 50))

  expect(mocks.enqueue).not.toHaveBeenCalled()
})
