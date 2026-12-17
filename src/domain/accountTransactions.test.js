import { describe, expect, it } from 'vitest'
import {
  accountSettlementState,
  canLinkAccount,
  linkedMovementCents,
  registeredAccountBalance,
  registeredAccountSummary,
} from './accountTransactions.js'

const paid = { type: 'expense', amount: '12,34', paymentStatus: 'paid', accountId: 'demo' }
const account = { id: 'demo', initialBalanceCents: 10000 }

describe('saldo registrado por conta', () => {
  it.each([
    [{}, -1234],
    [{ type: 'income' }, 1234],
    [{ isSavings: true, type: 'income', savingsMovement: 'deposit' }, -1234],
    [{ isSavings: true, type: 'income', savingsMovement: 'withdrawal' }, 1234],
    [{ paymentStatus: 'pending' }, 0],
    [{ paymentStatus: 'cancelled', isPaid: true }, 0],
    [{ paymentStatus: 'unknown', isPaid: true }, 0],
    [{ paymentStatus: undefined }, 0],
    [{ paymentStatus: undefined, isPaid: true }, -1234],
    [{ cardId: 'card' }, 0],
    [{ isCreditPurchase: true }, 0],
    [{ paymentMethod: 'credit_card' }, 0],
    [{ flowType: 'transfer' }, 0],
    [{ kind: 'transfer' }, 0],
    [{ amount: -12.34 }, 0],
  ])('calcula movimento %j', (fields, expected) => {
    expect(linkedMovementCents({ ...paid, ...fields })).toBe(expected)
  })

  it('exclui registros sem vínculo ou de outra conta', () => {
    expect(
      registeredAccountBalance(account, [
        paid,
        { ...paid, accountId: '' },
        { ...paid, accountId: 'other' },
      ]),
    ).toBe(8766)
  })

  it('preserva saldo de conta arquivada', () => {
    expect(registeredAccountBalance({ ...account, archived: true }, [paid])).toBe(8766)
  })

  it('rejeita saldo inicial inválido', () => {
    expect(registeredAccountBalance({ ...account, initialBalanceCents: '10000' }, [])).toBeNull()
  })

  it('bloqueia vínculo de crédito', () => {
    expect(canLinkAccount({ ...paid, cardId: 'card' })).toBe(false)
  })
})

describe('confirmação explícita e histórico', () => {
  it.each([
    [{ type: 'income' }, 1234],
    [{ isSavings: true, savingsMovement: 'deposit' }, -1234],
    [{ isSavings: true, savingsMovement: 'withdrawal' }, 1234],
  ])('confirma e desfaz %j', (fields, expected) => {
    const legacy = { ...paid, ...fields, paymentStatus: undefined }
    expect(accountSettlementState(legacy)).toBe('unknown')
    expect(linkedMovementCents(legacy)).toBe(0)
    expect(linkedMovementCents({ ...legacy, paymentStatus: 'paid' })).toBe(expected)
    expect(linkedMovementCents({ ...legacy, paymentStatus: 'pending', isPaid: false })).toBe(0)
  })
  it('não confunde desconhecido, parcial e pendente', () => {
    expect(
      registeredAccountSummary(account, [
        { ...paid, paymentStatus: undefined },
        { ...paid, paymentStatus: 'pending' },
        { ...paid, paymentStatus: 'partial', isPaid: true },
        { ...paid, paymentStatus: 'paid', isPaid: false },
      ]),
    ).toEqual({ balance: 10000, unknownCount: 2, pendingCount: 1, partialCount: 1 })
  })
})
