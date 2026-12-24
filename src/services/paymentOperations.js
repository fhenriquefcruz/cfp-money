import { deleteField, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase'
import { PAYMENT_BATCH_LIMIT, PAYMENT_STATUS, appendPaymentAudit } from '../domain/paymentControl'
import {
  isAlreadySettled,
  paymentError,
  protocolAmountCents,
  restoreSettlement,
  settlementSnapshot,
  undoTarget,
} from '../domain/paymentProtocol'

const STALE = 'Este lançamento mudou em outra aba ou aparelho. Confira o estado atual.'
const REUSED = 'Esta operação já foi usada com outros dados. Nada foi alterado.'
const REVERSED = 'Este pagamento já foi estornado.'
const REVIEW_REVERSAL = 'Este pagamento precisa de revisão antes do estorno.'

const userDoc = (uid, collection, id) => doc(db, 'users', uid, collection, id)
const toMillis = (value) => value?.toMillis?.() ?? new Date(value).getTime()

// Em disputa pela mesma gravação, as regras negam a segunda antes do conflito ser
// percebido. Reler uma vez revela se a operação já existe ou se o estado mudou.
async function runOperation(body) {
  try {
    return await runTransaction(db, body)
  } catch (error) {
    if (error.code !== 'permission-denied') throw error
    return runTransaction(db, body)
  }
}

const operationRecord = (key, fields) => ({
  schemaVersion: 1,
  operationId: key,
  source: 'web',
  createdAt: serverTimestamp(),
  ...fields,
})

function assertSameSettlement(operation, change, transaction) {
  const matches =
    operation.kind === 'transaction_settlement' &&
    operation.targetId === change.id &&
    operation.undoOf === change.undoOf &&
    (change.undoOf || operation.targetStatus === change.toStatus)

  if (!matches) throw paymentError(REUSED)

  if (!change.undoOf && change.toStatus === PAYMENT_STATUS.PAID) {
    // Sem data informada, a original vale se também usou a hora do servidor.
    const expectedDate = change.paidAt ?? operation.createdAt
    if (toMillis(operation.result.after.at) !== toMillis(expectedDate)) throw paymentError(REUSED)
  }

  if (transaction?.lastSettlementOperationId !== change.key) throw paymentError(STALE)
}

function prepareUndo(change, current, original, amountCents) {
  if (
    !original?.result?.before ||
    current.lastSettlementOperationId !== change.undoOf ||
    original.expectedRevision + 1 !== current.settlementRevision
  ) {
    throw paymentError(STALE)
  }
  if (original.amountCents !== amountCents) {
    throw paymentError('O valor mudou depois da confirmação. Marque o estado correto manualmente.')
  }

  const after = original.result.before
  // As regras aceitam o campo ausente, mas não regravar um null explícito.
  if ((after.hasStatus && after.status === null) || (after.hasPaid && after.paid === null)) {
    throw paymentError('O estado anterior não pode ser restaurado. Marque-o manualmente.')
  }
  return { after, targetStatus: undoTarget(after), fields: restoreSettlement(after, deleteField()) }
}

function prepareSettlement(change, current) {
  const paid = change.toStatus === PAYMENT_STATUS.PAID

  const before = settlementSnapshot(current)
  if (
    (current.settlementRevision ?? 0) !== (change.revision ?? 0) ||
    isAlreadySettled(before, change.toStatus)
  ) {
    throw paymentError(STALE)
  }
  if (!undoTarget(before)) {
    throw paymentError('Lançamentos parciais ou cancelados não podem ser alterados por aqui.')
  }
  if (paid && change.paidAt && toMillis(change.paidAt) > Date.now()) {
    throw paymentError('A data do pagamento não pode estar no futuro.')
  }

  const fields = {
    paymentStatus: change.toStatus,
    isPaid: paid,
    paidAt: paid ? (change.paidAt ?? serverTimestamp()) : null,
  }
  return { after: settlementSnapshot(fields), targetStatus: change.toStatus, fields }
}

// Tudo ou nada: até cinco itens, porque desfazer seis excede as leituras das regras.
export async function settlePayments(uid, changes, groupId) {
  if (!uid || !changes?.length) throw paymentError('Selecione ao menos um lançamento.')
  if (changes.length > PAYMENT_BATCH_LIMIT) {
    throw paymentError(`Selecione até ${PAYMENT_BATCH_LIMIT} lançamentos por vez.`)
  }

  // Operações são imutáveis: lê-las fora da transação é seguro e poupa o limite das regras.
  const originals = await Promise.all(
    changes.map(({ undoOf }) => undoOf && getDoc(userDoc(uid, 'paymentOperations', undoOf))),
  )

  return runOperation(async (writer) => {
    const loaded = await Promise.all(
      changes.map(async (change, index) => {
        const [operation, transaction] = await Promise.all([
          writer.get(userDoc(uid, 'paymentOperations', change.key)),
          writer.get(userDoc(uid, 'transactions', change.id)),
        ])
        return { change, operation, transaction, original: originals[index] }
      }),
    )

    if (loaded.some(({ operation }) => operation.exists())) {
      loaded.forEach(({ change, operation, transaction }) => {
        if (!operation.exists()) throw paymentError(REUSED)
        assertSameSettlement(operation.data(), change, transaction.data())
      })
      return { replayed: true }
    }

    // Prepara todos os itens antes da primeira escrita.
    const prepared = loaded.map(({ change, transaction, original }) => {
      if (!transaction.exists()) throw paymentError(STALE)
      const current = transaction.data()
      const amountCents = protocolAmountCents(current.amount)
      return {
        change,
        current,
        amountCents,
        ...(change.undoOf
          ? prepareUndo(change, current, original.data(), amountCents)
          : prepareSettlement(change, current)),
      }
    })

    prepared.forEach(({ change, current, amountCents, after, targetStatus, fields }) => {
      const revision = current.settlementRevision ?? 0

      writer.set(
        userDoc(uid, 'paymentOperations', change.key),
        operationRecord(change.key, {
          kind: 'transaction_settlement',
          targetId: change.id,
          targetStatus,
          expectedRevision: revision,
          amountCents,
          result: {
            outcome: 'applied',
            before: settlementSnapshot(current),
            after,
            newRevision: revision + 1,
          },
          ...(groupId ? { groupId } : {}),
          ...(change.undoOf ? { undoOf: change.undoOf } : {}),
        }),
      )
      writer.update(userDoc(uid, 'transactions', change.id), {
        ...fields,
        ...(change.audit
          ? { paymentAudit: appendPaymentAudit(current.paymentAudit, change.audit) }
          : {}),
        settlementRevision: revision + 1,
        lastSettlementOperationId: change.key,
        updatedAt: serverTimestamp(),
      })
    })

    return { replayed: false }
  })
}

function assertSameEvent(operation, event) {
  const { createdAt: _createdAt, operationId: _operationId, ...stored } = operation.result.after
  const names = Object.keys(event)
  if (
    names.length !== Object.keys(stored).length ||
    names.some((name) => stored[name] !== event[name])
  ) {
    throw paymentError(REUSED)
  }
}

export async function recordInvoicePayment(uid, key, event) {
  const reversal = event?.type === 'reversal'
  if (!uid || (!reversal && event?.type !== 'payment')) throw paymentError(REUSED)

  return runOperation(async (writer) => {
    const operationRef = userDoc(uid, 'paymentOperations', key)
    const operation = await writer.get(operationRef)
    if (operation.exists()) {
      assertSameEvent(operation.data(), event)
      return key
    }

    const amountCents = protocolAmountCents(event.amount)

    if (reversal) {
      const paymentId = event.reversesEventId
      const claimRef = userDoc(uid, 'paymentReversalClaims', paymentId)
      // Pagamentos antigos não têm protocolo: o ID fixo impede dois estornos do mesmo pagamento.
      const legacyRef = userDoc(uid, 'invoiceEvents', `estorno-${paymentId}`)
      const [payment, claim, legacyReversal] = await Promise.all([
        writer.get(userDoc(uid, 'invoiceEvents', paymentId)),
        writer.get(claimRef),
        writer.get(legacyRef),
      ])
      const original = payment.data()

      if (original?.type !== 'payment' || typeof original.amount !== 'number') {
        throw paymentError(REVIEW_REVERSAL)
      }
      if (!original.operationId) {
        if (legacyReversal.exists()) {
          if (legacyReversal.data().intentKey === key) return legacyRef.id
          throw paymentError(REVERSED)
        }
        if (event.amount > original.amount) throw paymentError(REVIEW_REVERSAL)
        writer.set(legacyRef, { ...event, intentKey: key, createdAt: serverTimestamp() })
        return legacyRef.id
      }
      if (claim.exists()) throw paymentError(REVERSED)
      if (original.amount !== event.amount) throw paymentError(REVIEW_REVERSAL)
      writer.set(claimRef, { operationId: key, createdAt: serverTimestamp() })
    }

    const stored = { ...event, operationId: key, createdAt: serverTimestamp() }
    writer.set(
      operationRef,
      operationRecord(key, {
        kind: reversal ? 'invoice_reversal' : 'invoice_payment',
        targetId: key,
        targetStatus: 'recorded',
        expectedRevision: 0,
        amountCents,
        result: { outcome: 'applied', before: null, after: stored, newRevision: 0 },
      }),
    )
    writer.set(userDoc(uid, 'invoiceEvents', key), stored)
    return key
  })
}
