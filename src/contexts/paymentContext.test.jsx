import React from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  settlePayments: vi.fn(),
  recordInvoicePayment: vi.fn(),
  addInvoiceEvent: vi.fn(),
  updateTransaction: vi.fn(),
  user: { uid: 'alice' },
  transactions: [],
}))

vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }))
vi.mock('../services/notificationService', () => ({ enqueueBudgetNotification: vi.fn() }))
vi.mock('../services/receiptCleanup', () => ({ resumeReceiptCleanup: vi.fn() }))
vi.mock('../repositories/appRepository', async () => {
  const { readFileSync } = await import('node:fs')
  const names = readFileSync('src/repositories/appRepository.js', 'utf8').match(/\w+(?=[,\s])/g)
  return {
    ...Object.fromEntries(names.map((name) => [name, vi.fn(async () => [])])),
    onTransactionsChange: (_uid, callback) => {
      callback(mocks.transactions)
      return () => {}
    },
    onInvoiceEventsChange: (_uid, callback) => {
      callback([])
      return () => {}
    },
    addInvoiceEvent: mocks.addInvoiceEvent,
    updateTransaction: mocks.updateTransaction,
    loadPaymentOperations: async () => ({
      settlePayments: mocks.settlePayments,
      recordInvoicePayment: mocks.recordInvoicePayment,
    }),
  }
})

import {
  InvoiceEventsProvider,
  TransactionsProvider,
  useInvoiceEvents,
  useTransactions,
} from './AppContext'

async function renderContext() {
  const captured = {}
  const Capture = () => {
    Object.assign(captured, useTransactions(), {
      createInvoiceEvent: useInvoiceEvents().createInvoiceEvent,
    })
    return null
  }
  render(
    <InvoiceEventsProvider userId="alice">
      <TransactionsProvider>
        <Capture />
      </TransactionsProvider>
    </InvoiceEventsProvider>,
  )
  await waitFor(() => expect(captured.transactions).toHaveLength(1))
  return captured
}

const keyOfCall = (index) => mocks.settlePayments.mock.calls[index][1][0].key

beforeEach(() => {
  vi.clearAllMocks()
  mocks.settlePayments.mockResolvedValue({})
  mocks.recordInvoicePayment.mockResolvedValue('evento')
  mocks.transactions = [
    { id: 'luz', type: 'expense', amount: 10, date: '2026-12-01', paymentStatus: 'pending' },
  ]
})

test('nova tentativa após perda de resposta reusa a chave; ação nova usa outra', async () => {
  const context = await renderContext()
  mocks.settlePayments.mockRejectedValueOnce(new Error('unavailable'))

  await act(async () => {
    await expect(context.setTransactionPaymentStatus('luz', true)).rejects.toThrow('unavailable')
    await context.setTransactionPaymentStatus('luz', true)
    await context.setTransactionPaymentStatus('luz', true)
  })

  expect(keyOfCall(1)).toBe(keyOfCall(0))
  expect(keyOfCall(2)).not.toBe(keyOfCall(0))
})

test('edição salva os dados e confirma o pagamento pelo protocolo', async () => {
  const context = await renderContext()
  const payment = { paymentStatus: 'paid', isPaid: true, paidAt: '2026-12-01T12:00:00.000Z' }

  await act(() => context.editTransaction('luz', { amount: 20, ...payment }))

  expect(mocks.updateTransaction).toHaveBeenCalledWith('alice', 'luz', { amount: 20 })
  expect(mocks.settlePayments.mock.calls[0][1]).toMatchObject([
    { id: 'luz', toStatus: 'paid', revision: 0 },
  ])
})

test('edição sem mudança de pagamento não cria operação', async () => {
  const context = await renderContext()

  await act(async () => {
    await context.editTransaction('luz', { amount: 20 })
    await context.editTransaction('luz', { amount: 20, paymentStatus: 'pending', isPaid: false })
  })

  expect(mocks.settlePayments).not.toHaveBeenCalled()
})

test('falha na confirmação não perde a edição já salva', async () => {
  const context = await renderContext()
  mocks.settlePayments.mockRejectedValueOnce(new Error('unavailable'))

  await act(() =>
    context.editTransaction('luz', { amount: 20, paymentStatus: 'paid', isPaid: true }),
  )

  expect(mocks.updateTransaction).toHaveBeenCalledTimes(1)
})

test('pagamento de fatura repetido reusa a chave; ajuste segue o caminho atual', async () => {
  const context = await renderContext()
  const payment = { type: 'payment', amount: 10 }
  mocks.recordInvoicePayment.mockRejectedValueOnce(new Error('unavailable'))

  await act(async () => {
    await expect(context.createInvoiceEvent(payment)).rejects.toThrow('unavailable')
    await context.createInvoiceEvent({ ...payment })
    await context.createInvoiceEvent({ type: 'adjustment', signedAmount: 1 })
  })

  const [first, second] = mocks.recordInvoicePayment.mock.calls
  expect(second[1]).toBe(first[1])
  expect(mocks.addInvoiceEvent).toHaveBeenCalledTimes(1)
})
