import { PAYMENT_STATUS } from './paymentControl'

const MAX_AMOUNT_CENTS = 999_999_999_999
const { PAID, PENDING, OVERDUE, UNKNOWN } = PAYMENT_STATUS

// `userMessage` diferencia o que pode ser exibido de erros internos do Firebase.
export function paymentError(message) {
  return Object.assign(new Error(message), { userMessage: message })
}

export function protocolAmountCents(amount) {
  const cents = typeof amount === 'number' ? Math.round(amount * 100) : 0

  if (!(cents > 0 && cents <= MAX_AMOUNT_CENTS && cents / 100 === amount)) {
    throw paymentError('O valor deste lançamento precisa de revisão. Edite e salve o valor antes.')
  }

  return cents
}

// Ausência e null são estados distintos: o desfazer precisa devolver cada um como era.
export function settlementSnapshot(data) {
  return {
    status: data.paymentStatus ?? null,
    paid: data.isPaid ?? null,
    at: data.paidAt ?? null,
    hasStatus: 'paymentStatus' in data,
    hasPaid: 'isPaid' in data,
    hasAt: 'paidAt' in data,
  }
}

export function restoreSettlement(snapshot, absent) {
  return {
    paymentStatus: snapshot.hasStatus ? snapshot.status : absent,
    isPaid: snapshot.hasPaid ? snapshot.paid : absent,
    paidAt: snapshot.hasAt ? snapshot.at : absent,
  }
}

// Espelha `validUndo` das regras. Sem destino de volta, o estado não entra no protocolo.
export function undoTarget({ status, paid }) {
  if (status === UNKNOWN) return paid === true ? null : UNKNOWN
  if (status === PAID) return PAID
  if (status === PENDING || status === OVERDUE) return PENDING
  if (status !== null) return null
  if (paid === null) return UNKNOWN
  return paid ? PAID : PENDING
}

export function isAlreadySettled({ status, paid }, target) {
  return (status === target || status === null) && paid === (target === PAID)
}
