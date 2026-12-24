// Executa o serviço real do app contra as regras, no Emulator.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { createServer } from 'vite'

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':')
const UID = 'alice'
const PAST = Timestamp.fromMillis(Date.UTC(2026, 0, 2, 12))
const PENDING = { paymentStatus: 'pending', isPaid: false, paidAt: null }
let environment
let server
let db
let service
let control

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-cfp-money-payments',
    firestore: { host, port: Number(port), rules: await readFile('firestore.rules', 'utf8') },
  })
  db = environment.authenticatedContext(UID).firestore()
  globalThis.__PAYMENT_TEST_DB__ = db
  server = await createServer({
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [
      {
        name: 'emulator-db',
        enforce: 'pre',
        resolveId: (id) => (id === './firebase' ? '\0emulator-db' : null),
        load: (id) =>
          id === '\0emulator-db'
            ? `export const db = globalThis.__PAYMENT_TEST_DB__
export const auth = { currentUser: { uid: '${UID}' } }`
            : null,
      },
    ],
  })
  service = await server.ssrLoadModule('/src/services/paymentOperations.js')
  control = await server.ssrLoadModule('/src/domain/paymentControl.js')
})

after(async () => {
  await server?.close()
  await environment?.cleanup()
})

beforeEach(() => environment.clearFirestore())

const ref = (name, id) => doc(db, 'users', UID, name, id)
const read = async (name, id) => (await getDoc(ref(name, id))).data()
const count = async (name) => (await getDocs(collection(db, 'users', UID, name))).size
const seed = (name, id, data) =>
  environment.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore(), 'users', UID, name, id), data),
  )
const seedExpense = (id, data = PENDING) =>
  seed('transactions', id, { type: 'expense', amount: 100.1, ...data })
const pay = (id, extra = {}) => ({ id, key: randomUUID(), toStatus: 'paid', revision: 0, ...extra })
const settle = (...changes) => service.settlePayments(UID, changes)
const settlementOf = (data) =>
  Object.fromEntries(
    ['paymentStatus', 'isPaid', 'paidAt']
      .filter((key) => key in data)
      .map((key) => [key, data[key]]),
  )

test('repetir a mesma chave devolve sucesso sem nova escrita', async () => {
  await seedExpense('a')
  const change = pay('a')
  assert.deepEqual(await settle(change), { replayed: false })
  const first = await read('transactions', 'a')
  assert.deepEqual(await settle(change), { replayed: true })
  assert.deepEqual(await read('transactions', 'a'), first)
  assert.equal(first.settlementRevision, 1)
  assert.equal(await count('paymentOperations'), 1)
})

test('duplo clique simultâneo grava uma única vez', async () => {
  await seedExpense('a')
  const change = pay('a')
  await Promise.all([settle(change), settle(change)])
  assert.equal((await read('transactions', 'a')).settlementRevision, 1)
  assert.equal(await count('paymentOperations'), 1)
})

test('chave reusada com outra data, destino ou lançamento é rejeitada', async () => {
  await seedExpense('a')
  await seedExpense('b')
  const change = pay('a', { paidAt: PAST })
  await settle(change)
  await settle(change)
  const other = Timestamp.fromMillis(PAST.toMillis() - 1000)
  await assert.rejects(settle({ ...change, paidAt: other }), /outros dados/)
  await assert.rejects(settle({ ...change, paidAt: undefined }), /outros dados/)
  await assert.rejects(settle({ ...change, toStatus: 'pending' }), /outros dados/)
  await assert.rejects(settle({ ...change, id: 'b' }), /outros dados/)
  assert.equal((await read('transactions', 'b')).settlementRevision, undefined)
})

test('paidAt futuro, parcial, cancelado e valor legado são bloqueados', async () => {
  await seedExpense('future')
  await seedExpense('text', { ...PENDING, amount: '100' })
  await seedExpense('partial', { paymentStatus: 'partial', isPaid: false })
  await seedExpense('cancelled', { paymentStatus: 'cancelled', isPaid: false })
  await assert.rejects(settle(pay('future', { paidAt: new Date(Date.now() + 60000) })), /futuro/)
  await assert.rejects(settle(pay('text')), /revisão/)
  await assert.rejects(settle(pay('partial')), /parciais ou cancelados/)
  await assert.rejects(settle(pay('cancelled')), /parciais ou cancelados/)
  assert.equal(await count('paymentOperations'), 0)
})

test('segunda aba com estado vencido não sobrescreve o pagamento', async () => {
  await seedExpense('a')
  await settle(pay('a', { paidAt: PAST }))
  await assert.rejects(settle(pay('a')), /outra aba/)
  assert.equal((await read('transactions', 'a')).paidAt.toMillis(), PAST.toMillis())
})

test('lote é atômico e limitado a cinco', async () => {
  const ids = ['0', '1', '2', '3', '4', '5']
  await Promise.all(ids.map((id) => seedExpense(id)))
  await assert.rejects(settle(...ids.map((id) => pay(id))), /até 5/)
  await seedExpense('4', { ...PENDING, amount: '100' })
  await assert.rejects(settle(...ids.slice(0, 5).map((id) => pay(id))), /revisão/)
  assert.equal(await count('paymentOperations'), 0)
  assert.equal((await read('transactions', '0')).isPaid, false)
})

test('confirmar e desfazer cinco itens restaura cada estado original', async () => {
  const originals = {
    ausente: {},
    pendente: PENDING,
    vencido: { paymentStatus: 'overdue', isPaid: false },
    booleano: { isPaid: false },
    desconhecido: { paymentStatus: 'unknown', isPaid: false, paidAt: null },
  }
  for (const [id, data] of Object.entries(originals)) await seedExpense(id, data)
  const items = await Promise.all(
    Object.keys(originals).map(async (id) => ({ ...(await read('transactions', id)), id })),
  )
  const bulk = control.buildPaymentBulkOperation(items, 'paid')
  assert.equal(bulk.changes.length, 5)
  await service.settlePayments(UID, bulk.changes, bulk.operationId)
  assert.equal((await read('transactions', 'ausente')).isPaid, true)

  const undo = control.buildPaymentUndoOperation(bulk)
  await service.settlePayments(UID, undo.changes, undo.operationId)
  assert.deepEqual(await service.settlePayments(UID, undo.changes, undo.operationId), {
    replayed: true,
  })
  for (const [id, data] of Object.entries(originals)) {
    const restored = await read('transactions', id)
    assert.deepEqual(settlementOf(restored), data, id)
    assert.equal(restored.settlementRevision, 2)
    assert.equal(restored.paymentAudit.length, 2)
  }
})

test('status ou isPaid nulo pode ser confirmado, mas o desfazer é recusado', async () => {
  const nullish = {
    status: { paymentStatus: null, isPaid: false },
    paid: { paymentStatus: 'pending', isPaid: null },
  }
  for (const [id, data] of Object.entries(nullish)) {
    await seedExpense(id, data)
    const change = pay(id)
    await settle(change)
    await assert.rejects(settle({ id, key: randomUUID(), undoOf: change.key }), /manualmente/)
    assert.equal((await read('transactions', id)).isPaid, true)
    await settle(pay(id, { toStatus: 'pending', revision: 1 }))
    assert.deepEqual(settlementOf(await read('transactions', id)), PENDING)
  }
})

test('desfazer devolve a ausência de data e a data em texto', async () => {
  const text = { paymentStatus: 'paid', isPaid: true, paidAt: '2026-01-02T12:00:00.000Z' }
  const undated = { paymentStatus: 'paid', isPaid: true, paidAt: null }
  for (const [id, data] of Object.entries({ text, undated })) {
    await seedExpense(id, data)
    const change = pay(id, { toStatus: 'pending' })
    await settle(change)
    await settle({ id, key: randomUUID(), undoOf: change.key })
    assert.deepEqual(settlementOf(await read('transactions', id)), data)
  }
})

test('desfazer é recusado depois de outra mudança ou de novo valor', async () => {
  await seedExpense('a')
  const first = pay('a')
  await settle(first)
  await updateDoc(ref('transactions', 'a'), { amount: 50 })
  await assert.rejects(settle({ id: 'a', key: randomUUID(), undoOf: first.key }), /valor mudou/)
  await settle(pay('a', { toStatus: 'pending', revision: 1 }))
  await assert.rejects(settle({ id: 'a', key: randomUUID(), undoOf: first.key }), /outra aba/)
})

const payment = {
  type: 'payment',
  amount: 100.1,
  cardId: 'card',
  invoiceKey: 'card:2026-12',
  invoiceMonth: '2026-12',
  eventDate: '2026-12-10',
}
const reversalOf = (id) => ({ ...payment, type: 'reversal', reversesEventId: id })
const record = (key, event) => service.recordInvoicePayment(UID, key, event)

test('pagamento de fatura repetido não duplica e recusa dados diferentes', async () => {
  const key = randomUUID()
  await Promise.all([record(key, payment), record(key, payment)])
  assert.equal(await record(key, payment), key)
  await assert.rejects(record(key, { ...payment, amount: 99 }), /outros dados/)
  assert.equal(await count('invoiceEvents'), 1)
  assert.equal(await count('paymentOperations'), 1)
})

test('pagamento protegido aceita um único estorno', async () => {
  const id = await record(randomUUID(), payment)
  const key = randomUUID()
  await record(key, reversalOf(id))
  assert.equal(await record(key, reversalOf(id)), key)
  await assert.rejects(record(randomUUID(), reversalOf(id)), /já foi estornado/)
  assert.equal(await count('invoiceEvents'), 2)
})

test('pagamento legado aceita um único estorno e o indeterminado é bloqueado', async () => {
  await seed('invoiceEvents', 'antigo', payment)
  await seed('invoiceEvents', 'texto', { ...payment, amount: '100' })
  const key = randomUUID()
  const id = await record(key, reversalOf('antigo'))
  assert.equal(await record(key, reversalOf('antigo')), id)
  await assert.rejects(record(randomUUID(), reversalOf('antigo')), /já foi estornado/)
  await assert.rejects(record(randomUUID(), reversalOf('texto')), /revisão/)
  await assert.rejects(record(randomUUID(), reversalOf('inexistente')), /revisão/)
  assert.equal(await count('invoiceEvents'), 3)
})

test('parcelas do cartão são criadas, pagas e desfeitas uma a uma', async () => {
  const { buildCardInstallments } = await server.ssrLoadModule('/src/domain/cardInstallments.js')
  const items = buildCardInstallments({
    baseData: { description: 'Bike', categoryId: 'food' },
    totalAmount: 100,
    installments: 3,
    purchaseDate: '2026-12-10',
    card: { id: 'card', name: 'Cartão', closingDay: 5, dueDay: 12 },
    overrides: { 1: { amount: 40.55 } },
  }).map(control.ensureTransactionPaymentDefaults)
  await Promise.all(items.map((item, index) => setDoc(ref('transactions', `p${index}`), item)))

  const change = pay('p1')
  await settle(change)
  assert.equal((await read('transactions', 'p1')).paymentStatus, 'paid')
  assert.equal((await read('transactions', 'p0')).paymentStatus, 'pending')
  await settle({ id: 'p1', key: randomUUID(), undoOf: change.key })
  assert.deepEqual(settlementOf(await read('transactions', 'p1')), PENDING)
  await assert.rejects(
    updateDoc(ref('transactions', 'p2'), { paymentStatus: 'paid', isPaid: true }),
  )
})
