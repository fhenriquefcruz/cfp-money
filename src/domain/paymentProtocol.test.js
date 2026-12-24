import { describe, expect, test } from 'vitest'
import {
  isAlreadySettled,
  protocolAmountCents,
  restoreSettlement,
  settlementSnapshot,
  undoTarget,
} from './paymentProtocol'

describe('protocolo de pagamentos', () => {
  test('aceita só valores numéricos com centavos exatos', () => {
    expect(protocolAmountCents(1234.56)).toBe(123456)
    for (const amount of ['100', 0, -1, 10.005, Number.NaN, undefined]) {
      expect(() => protocolAmountCents(amount)).toThrow('precisa de revisão')
    }
  })

  test('restaura ausência, null e texto como estavam', () => {
    for (const original of [
      {},
      { paymentStatus: null, isPaid: true },
      { paymentStatus: 'paid', isPaid: true, paidAt: '2026-01-02T12:00:00.000Z' },
    ]) {
      const restored = restoreSettlement(settlementSnapshot(original), 'AUSENTE')
      const present = Object.entries(restored).filter(([, value]) => value !== 'AUSENTE')
      expect(Object.fromEntries(present)).toEqual(original)
    }
  })

  test.each([
    [{}, 'unknown'],
    [{ isPaid: true }, 'paid'],
    [{ isPaid: false }, 'pending'],
    [{ paymentStatus: 'overdue', isPaid: false }, 'pending'],
    [{ paymentStatus: 'partial', isPaid: false }, null],
    [{ paymentStatus: 'cancelled', isPaid: false }, null],
  ])('destino do desfazer para %o é %s', (transaction, expected) => {
    expect(undoTarget(settlementSnapshot(transaction))).toBe(expected)
  })

  test('status pago com isPaid falso ainda precisa de confirmação', () => {
    const contradictory = settlementSnapshot({ paymentStatus: 'paid', isPaid: false })
    expect(isAlreadySettled(contradictory, 'paid')).toBe(false)
    expect(isAlreadySettled(settlementSnapshot({ isPaid: true }), 'paid')).toBe(true)
  })
})
