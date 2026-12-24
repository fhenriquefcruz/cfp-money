import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  Timestamp,
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'

const PROJECT_ID = 'demo-cfp-money-security'

const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'

const [host, rawPort] = emulatorAddress.split(':')
const port = Number(rawPort || 8080)

let environment

const initialUser = (email) => ({
  email,
  displayName: email.split('@')[0],
  plan: 'trial',
  trialStart: Timestamp.now(),
  premiumUntil: null,
  blocked: false,
  createdAt: Timestamp.now(),
})

const customCategory = (ownerUid, name = 'Categoria própria') => ({
  name,
  icon: '🧪',
  color: '#334155',
  type: 'expense',
  isDefault: false,
  ownerUid,
})

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host,
      port,
      rules: await readFile('firestore.rules', 'utf8'),
    },
  })
})

after(async () => {
  await environment?.cleanup()
})

beforeEach(async () => {
  await environment.clearFirestore()

  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore()

    await Promise.all([
      setDoc(doc(database, 'users', 'alice'), initialUser('alice@example.com')),
      setDoc(doc(database, 'users', 'bob'), initialUser('bob@example.com')),
      setDoc(doc(database, 'users', 'alice', 'transactions', 'transaction-1'), {
        description: 'Registro privado',
        amount: 100,
      }),
      setDoc(doc(database, 'categories', 'default-food'), {
        name: 'Alimentação',
        icon: '🍔',
        color: '#f97316',
        type: 'expense',
        isDefault: true,
        ownerUid: null,
      }),
      setDoc(doc(database, 'categories', 'alice-custom'), customCategory('alice')),
      setDoc(doc(database, 'adminAudit', 'audit-1'), {
        actorUid: 'admin-user',
        action: 'test',
      }),
    ])
  })
})

const accountFields = (overrides = {}) => ({
  name: 'Conta fictícia',
  type: 'bank',
  institution: 'Banco teste',
  color: '#3478c9',
  icon: 'landmark',
  initialBalanceCents: 12345,
  archived: false,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...overrides,
})

test('contas: titular cria, lista, edita e arquiva sem excluir', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  const account = doc(alice, 'users', 'alice', 'accounts', 'account-1')
  const originalTransaction = doc(alice, 'users', 'alice', 'transactions', 'transaction-1')
  const original = (await getDoc(originalTransaction)).data()
  await assertSucceeds(setDoc(account, accountFields()))
  await assertSucceeds(getDocs(collection(alice, 'users', 'alice', 'accounts')))
  const createdAt = (await getDoc(account)).data().createdAt
  await assertSucceeds(
    updateDoc(account, {
      name: 'Conta editada',
      initialBalanceCents: -123,
      updatedAt: serverTimestamp(),
    }),
  )
  await assertFails(
    updateDoc(account, { archived: true, initialBalanceCents: 0, updatedAt: serverTimestamp() }),
  )
  await assertSucceeds(updateDoc(account, { archived: true, updatedAt: serverTimestamp() }))
  const archived = (await getDoc(account)).data()
  assert.equal(archived.archived, true)
  assert.equal(archived.initialBalanceCents, -123)
  assert.ok(archived.createdAt.isEqual(createdAt))
  await assertFails(updateDoc(account, { archived: false, updatedAt: serverTimestamp() }))
  await assertFails(
    updateDoc(account, { name: 'Alteração indevida', updatedAt: serverTimestamp() }),
  )
  await assertFails(deleteDoc(account))
  assert.deepEqual((await getDoc(originalTransaction)).data(), original)
})

test('contas: nega outro UID, não autenticado e admin que não é titular', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  await assertSucceeds(
    setDoc(doc(alice, 'users', 'alice', 'accounts', 'account-1'), accountFields()),
  )
  for (const database of [
    environment.authenticatedContext('bob').firestore(),
    environment.unauthenticatedContext().firestore(),
    environment.authenticatedContext('admin-test', { admin: true }).firestore(),
  ]) {
    const foreign = doc(database, 'users', 'alice', 'accounts', 'account-1')
    await assertFails(getDoc(foreign))
    await assertFails(getDocs(collection(database, 'users', 'alice', 'accounts')))
    await assertFails(updateDoc(foreign, { archived: true, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(database, 'users', 'alice', 'accounts', 'new'), accountFields()))
    await assertFails(deleteDoc(foreign))
  }
})

test('contas: regra genérica não contorna validação, timestamps ou subcoleções', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  const account = doc(alice, 'users', 'alice', 'accounts', 'account-1')
  for (const invalid of [
    { name: '' },
    { name: '  ' },
    { type: 'invalid' },
    { institution: '' },
    { type: ['bank'] },
    { icon: ['landmark'] },
    { type: 'cash', institution: 123 },
    { color: 'red' },
    { icon: 'unknown' },
    { initialBalanceCents: 1.5 },
    { initialBalanceCents: '123' },
    { initialBalanceCents: 1000000000000 },
    { archived: true },
    { uid: 'bob' },
    { createdAt: Timestamp.fromMillis(0) },
    { updatedAt: Timestamp.fromMillis(0) },
  ])
    await assertFails(setDoc(account, accountFields(invalid)))
  const missing = accountFields()
  delete missing.name
  await assertFails(setDoc(account, missing))
  await assertSucceeds(setDoc(account, accountFields({ type: 'cash', institution: '' })))
  await assertFails(
    updateDoc(account, { createdAt: Timestamp.fromMillis(0), updatedAt: serverTimestamp() }),
  )
  await assertFails(
    updateDoc(account, { name: 'Sem timestamp novo', updatedAt: Timestamp.fromMillis(0) }),
  )
  await assertFails(
    setDoc(doc(alice, 'users', 'alice', 'accounts', 'account-1', 'nested', 'data'), { any: true }),
  )
})

test('nega acesso para usuário não autenticado', async () => {
  const database = environment.unauthenticatedContext().firestore()

  await assertFails(getDoc(doc(database, 'users', 'alice')))
})

test('isola documentos principais entre usuários', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  await assertSucceeds(getDoc(doc(aliceDatabase, 'users', 'alice')))

  await assertFails(getDoc(doc(aliceDatabase, 'users', 'bob')))
})

test('isola subcoleções financeiras entre usuários', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  const bobDatabase = environment.authenticatedContext('bob').firestore()

  await assertSucceeds(
    getDoc(doc(aliceDatabase, 'users', 'alice', 'transactions', 'transaction-1')),
  )

  await assertFails(getDoc(doc(bobDatabase, 'users', 'alice', 'transactions', 'transaction-1')))

  await assertSucceeds(
    setDoc(doc(aliceDatabase, 'users', 'alice', 'transactions', 'transaction-2'), {
      description: 'Registro da Alice',
      amount: 50,
    }),
  )
})

test('permite somente criação inicial segura do usuário', async () => {
  const charlieDatabase = environment.authenticatedContext('charlie').firestore()

  await assertSucceeds(
    setDoc(doc(charlieDatabase, 'users', 'charlie'), initialUser('charlie@example.com')),
  )

  const premiumDatabase = environment.authenticatedContext('premium-client').firestore()

  await assertFails(
    setDoc(doc(premiumDatabase, 'users', 'premium-client'), {
      ...initialUser('premium@example.com'),
      plan: 'premium',
    }),
  )

  const adminFieldDatabase = environment.authenticatedContext('fake-admin').firestore()

  await assertFails(
    setDoc(doc(adminFieldDatabase, 'users', 'fake-admin'), {
      ...initialUser('fake-admin@example.com'),
      admin: true,
    }),
  )

  const anotherUserDatabase = environment.authenticatedContext('mallory').firestore()

  await assertFails(
    setDoc(doc(anotherUserDatabase, 'users', 'victim'), initialUser('victim@example.com')),
  )
})

test('permite alterações comuns do perfil', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  const userReference = doc(aliceDatabase, 'users', 'alice')

  await assertSucceeds(
    updateDoc(userReference, {
      displayName: 'Alice atualizada',
      updatedAt: Timestamp.now(),
    }),
  )

  await assertSucceeds(
    updateDoc(userReference, {
      email: 'alice.updated@example.com',
      updatedAt: Timestamp.now(),
    }),
  )

  await assertSucceeds(
    updateDoc(userReference, {
      moneySettings: {
        preferredLanguage: 'pt-BR',
      },
      moneySettingsUpdatedAt: Timestamp.now(),
    }),
  )
})

test('permite telemetria própria de atividade sem liberar campos administrativos', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()
  const userReference = doc(aliceDatabase, 'users', 'alice')

  await assertSucceeds(
    updateDoc(userReference, {
      lastSignInAt: Timestamp.fromDate(new Date('2026-09-30T11:00:00.000Z')),
      lastSeenAt: serverTimestamp(),
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      lastSeenAt: Timestamp.fromDate(new Date('2030-01-01T00:00:00.000Z')),
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      lastSignInAt: Timestamp.fromDate(new Date('2030-01-01T00:00:00.000Z')),
      lastSeenAt: serverTimestamp(),
    }),
  )
})

test('impede escalação de plano e bloqueio pelo cliente', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  const userReference = doc(aliceDatabase, 'users', 'alice')

  await assertFails(
    updateDoc(userReference, {
      plan: 'premium',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      blocked: true,
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      premiumUntil: Timestamp.now(),
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      accessUpdatedBy: 'alice',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      email: 123,
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      displayName: {
        value: 'Alice',
      },
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      moneySettings: 'configuração inválida',
    }),
  )

  await assertFails(deleteDoc(userReference))
})

test('protege categorias padrão e propriedade', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  const bobDatabase = environment.authenticatedContext('bob').firestore()

  await assertSucceeds(getDoc(doc(aliceDatabase, 'categories', 'default-food')))

  await assertSucceeds(getDoc(doc(aliceDatabase, 'categories', 'alice-custom')))

  await assertFails(getDoc(doc(bobDatabase, 'categories', 'alice-custom')))

  await assertSucceeds(
    setDoc(
      doc(aliceDatabase, 'categories', 'alice-created'),
      customCategory('alice', 'Nova categoria'),
    ),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'categories', 'fake-default'), {
      ...customCategory('alice'),
      isDefault: true,
    }),
  )

  await assertFails(setDoc(doc(aliceDatabase, 'categories', 'fake-owner'), customCategory('bob')))
})

test('impede transferência ou promoção de categoria', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  const categoryReference = doc(aliceDatabase, 'categories', 'alice-custom')

  await assertSucceeds(
    updateDoc(categoryReference, {
      name: 'Categoria atualizada',
    }),
  )

  await assertFails(
    updateDoc(categoryReference, {
      ownerUid: 'bob',
    }),
  )

  await assertFails(
    updateDoc(categoryReference, {
      isDefault: true,
    }),
  )

  const bobDatabase = environment.authenticatedContext('bob').firestore()

  await assertFails(deleteDoc(doc(bobDatabase, 'categories', 'alice-custom')))
})

test('permite leituras administrativas previstas', async () => {
  const adminDatabase = environment.authenticatedContext('admin-user', { admin: true }).firestore()

  await assertSucceeds(getDoc(doc(adminDatabase, 'users', 'alice')))

  await assertSucceeds(getDoc(doc(adminDatabase, 'adminAudit', 'audit-1')))

  await assertSucceeds(getDoc(doc(adminDatabase, 'categories', 'alice-custom')))

  await assertFails(
    setDoc(doc(adminDatabase, 'adminAudit', 'client-audit'), {
      action: 'forbidden',
    }),
  )
})

test('valida assinantes de notificações', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  await assertSucceeds(
    setDoc(doc(aliceDatabase, 'notificationSubscribers', 'alice'), {
      uid: 'alice',
      enabled: true,
      updatedAt: Timestamp.now(),
    }),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'notificationSubscribers', 'bob'), {
      uid: 'bob',
      enabled: true,
      updatedAt: Timestamp.now(),
    }),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'notificationSubscribers', 'alice'), {
      uid: 'alice',
      enabled: true,
      updatedAt: Timestamp.now(),
      destination: 'external@example.com',
    }),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'notificationSubscribers', 'alice'), {
      uid: 'alice',
      enabled: false,
      updatedAt: Timestamp.now(),
    }),
  )
})

test('bloqueia coleções internas e caminhos desconhecidos', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()

  await assertFails(
    setDoc(doc(aliceDatabase, 'privacyAudit', 'client-write'), {
      uid: 'alice',
    }),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'unexpectedCollection', 'document'), {
      value: true,
    }),
  )
})

test('permite ao admin atualizar somente campos de acesso com autoria própria', async () => {
  const adminDatabase = environment.authenticatedContext('admin-user', { admin: true }).firestore()
  const userReference = doc(adminDatabase, 'users', 'alice')
  const now = Timestamp.now()

  await assertSucceeds(
    updateDoc(userReference, {
      plan: 'premium',
      premiumUntil: Timestamp.fromMillis(now.toMillis() + 30 * 86_400_000),
      blocked: false,
      updatedAt: now,
      accessUpdatedAt: now,
      accessUpdatedBy: 'admin-user',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      blocked: true,
      updatedAt: now,
      accessUpdatedAt: now,
      accessUpdatedBy: 'outro-admin',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      displayName: 'Alterado pelo admin',
      updatedAt: now,
      accessUpdatedAt: now,
      accessUpdatedBy: 'admin-user',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      plan: 'premium',
      premiumUntil: null,
      updatedAt: now,
      accessUpdatedAt: now,
      accessUpdatedBy: 'admin-user',
    }),
  )

  await assertFails(
    updateDoc(userReference, {
      plan: 'trial',
      premiumUntil: null,
      updatedAt: now,
      accessUpdatedAt: now,
      accessUpdatedBy: 'admin-user',
    }),
  )
})

test('protege solicitações de suporte e permite resposta administrativa', async () => {
  const aliceDatabase = environment.authenticatedContext('alice').firestore()
  const bobDatabase = environment.authenticatedContext('bob').firestore()
  const adminDatabase = environment.authenticatedContext('admin-user', { admin: true }).firestore()
  const requestReference = doc(aliceDatabase, 'supportRequests', 'support-alice-1')
  const now = Timestamp.now()

  await assertSucceeds(
    setDoc(requestReference, {
      uid: 'alice',
      email: 'alice@example.com',
      protocol: 'support-alice-1',
      category: 'privacy',
      subject: 'Exercício de direito',
      message: 'Quero confirmar quais dados estão vinculados à minha conta.',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    }),
  )

  await assertSucceeds(getDoc(requestReference))
  await assertFails(getDoc(doc(bobDatabase, 'supportRequests', 'support-alice-1')))
  await assertSucceeds(getDoc(doc(adminDatabase, 'supportRequests', 'support-alice-1')))

  await assertFails(
    updateDoc(requestReference, {
      status: 'closed',
    }),
  )

  await assertSucceeds(
    updateDoc(doc(adminDatabase, 'supportRequests', 'support-alice-1'), {
      status: 'answered',
      response: 'Solicitação recebida e respondida pelo canal oficial.',
      respondedAt: now,
      updatedAt: now,
      responderUid: 'admin-user',
    }),
  )

  await assertFails(
    setDoc(doc(aliceDatabase, 'supportRequests', 'support-alice-invalid'), {
      uid: 'alice',
      email: 'alice@example.com',
      protocol: 'outro-protocolo',
      category: 'privacy',
      subject: 'Teste',
      message: 'Mensagem suficientemente longa.',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    }),
  )
})

test('conciliação de cartão respeita titularidade e restaura dados sem duplicar despesas', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  const bob = environment.authenticatedContext('bob').firestore()
  const transaction = doc(alice, 'users', 'alice', 'transactions', 'legacy-card-test')
  const card = doc(alice, 'users', 'alice', 'creditCards', 'card-test')
  const original = {
    type: 'expense',
    paymentMethod: 'credit_card',
    amount: 92.41,
    date: '2026-10-07',
    installmentNum: 2,
    installmentOf: 3,
    categoryId: 'food',
  }

  await assertSucceeds(setDoc(transaction, original))
  await assertSucceeds(
    setDoc(card, { name: 'Cartão de teste', last4: '1234', closingDay: 5, dueDay: 12 }),
  )
  const forbidden = doc(bob, 'users', 'alice', 'transactions', 'legacy-card-test')
  await assertFails(updateDoc(forbidden, { cardId: 'card-test' }))

  await assertSucceeds(
    runTransaction(alice, async (operation) => {
      const [purchase, registeredCard] = await Promise.all([
        operation.get(transaction),
        operation.get(card),
      ])
      assert.equal(purchase.exists(), true)
      assert.equal(registeredCard.exists(), true)
      assert.equal(purchase.data().cardId, undefined)
      const changes = {
        cardId: registeredCard.id,
        cardName: registeredCard.data().name,
        cardLast4: registeredCard.data().last4,
        cardClosingDay: registeredCard.data().closingDay,
        cardDueDay: registeredCard.data().dueDay,
        invoiceMonth: '2026-10',
        isCreditPurchase: true,
      }
      operation.update(transaction, {
        ...changes,
        cardReconciliation: {
          version: 1,
          cardId: registeredCard.id,
          previous: {},
          absent: Object.keys(changes),
          applied: changes,
        },
        updatedAt: serverTimestamp(),
      })
    }),
  )

  const linked = (await getDoc(transaction)).data()
  assert.equal(linked.cardId, 'card-test')
  assert.equal(linked.invoiceMonth, '2026-10')
  for (const key of Object.keys(original)) assert.deepEqual(linked[key], original[key])
  await assertFails(updateDoc(forbidden, { invoiceMonth: '2026-11' }))

  await assertSucceeds(
    runTransaction(alice, async (operation) => {
      const snapshot = await operation.get(transaction)
      const current = snapshot.data()
      assert.equal(current.cardReconciliation.cardId, current.cardId)
      operation.update(transaction, {
        ...Object.fromEntries(current.cardReconciliation.absent.map((key) => [key, deleteField()])),
        cardReconciliation: deleteField(),
        updatedAt: serverTimestamp(),
      })
    }),
  )
  const restored = (await getDoc(transaction)).data()
  for (const key of Object.keys(original)) assert.deepEqual(restored[key], original[key])
  assert.equal(restored.cardId, undefined)
  assert.equal(restored.cardReconciliation, undefined)
})

test('vínculo opcional e liquidação: UID, arquivo, estados e lote', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  const bob = environment.authenticatedContext('bob').firestore()
  const account = doc(alice, 'users', 'alice', 'accounts', 'linked-demo')
  const tx = doc(alice, 'users', 'alice', 'transactions', 'linked-demo')
  await assertSucceeds(setDoc(account, accountFields()))
  await assertSucceeds(setDoc(tx, { type: 'income', amount: 12, accountId: 'linked-demo' }))
  await assertFails(
    updateDoc(tx, { paymentStatus: 'paid', isPaid: true, paidAt: serverTimestamp() }),
  )
  await assertFails(updateDoc(tx, { paymentStatus: 'invented' }))
  await assertFails(updateDoc(tx, { isPaid: 'true' }))
  await assertFails(updateDoc(tx, { paidAt: 42 }))
  await assertFails(updateDoc(tx, { accountId: ['linked-demo'] }))
  await assertFails(updateDoc(tx, { accountId: '../linked-demo' }))
  await assertFails(
    setDoc(doc(bob, 'users', 'bob', 'transactions', 'foreign'), {
      type: 'income',
      accountId: 'linked-demo',
    }),
  )
  await assertFails(
    updateDoc(doc(bob, 'users', 'alice', 'transactions', 'linked-demo'), { accountId: '' }),
  )
  await assertFails(
    setDoc(doc(alice, 'users', 'alice', 'transactions', 'credit-link'), {
      type: 'expense',
      paymentMethod: 'credit_card',
      accountId: 'linked-demo',
    }),
  )
  const validBatch = writeBatch(alice)
  validBatch.set(doc(alice, 'users', 'alice', 'transactions', 'valid-one'), {
    type: 'income',
    accountId: 'linked-demo',
  })
  validBatch.set(doc(alice, 'users', 'alice', 'transactions', 'valid-two'), {
    type: 'expense',
    accountId: 'linked-demo',
  })
  await assertSucceeds(validBatch.commit())
  const batch = writeBatch(alice)
  batch.set(doc(alice, 'users', 'alice', 'transactions', 'batch-ok'), {
    type: 'expense',
    accountId: 'linked-demo',
  })
  batch.set(doc(alice, 'users', 'alice', 'transactions', 'batch-bad'), {
    type: 'expense',
    accountId: 'missing',
  })
  await assertFails(batch.commit())
  assert.equal(
    (await getDoc(doc(alice, 'users', 'alice', 'transactions', 'batch-ok'))).exists(),
    false,
  )
  await assertSucceeds(updateDoc(account, { archived: true, updatedAt: serverTimestamp() }))
  await assertSucceeds(updateDoc(tx, { description: 'Histórico fictício' }))
  await assertFails(
    setDoc(doc(alice, 'users', 'alice', 'transactions', 'new-link'), {
      type: 'income',
      accountId: 'linked-demo',
    }),
  )
  await assertSucceeds(updateDoc(tx, { accountId: '' }))
})

// MR-003: protocolo de pagamentos, obrigatório desde a fase C.
const mrOperationId = '11111111-1111-4111-8111-111111111111'
const mrUnknown = {
  status: null,
  paid: null,
  at: null,
  hasStatus: false,
  hasPaid: false,
  hasAt: false,
}
const mrPaid = (at = serverTimestamp()) => ({
  status: 'paid',
  paid: true,
  at,
  hasStatus: true,
  hasPaid: true,
  hasAt: true,
})
const mrOperation = (overrides = {}) => ({
  schemaVersion: 1,
  operationId: mrOperationId,
  kind: 'transaction_settlement',
  targetId: 'transaction-1',
  targetStatus: 'paid',
  expectedRevision: 0,
  amountCents: 10000,
  source: 'web',
  result: { outcome: 'applied', before: mrUnknown, after: mrPaid(), newRevision: 1 },
  createdAt: serverTimestamp(),
  ...overrides,
})
const mrSettlement = (overrides = {}) => ({
  paymentStatus: 'paid',
  isPaid: true,
  paidAt: serverTimestamp(),
  settlementRevision: 1,
  lastSettlementOperationId: mrOperationId,
  ...overrides,
})
const mrRef = (db, collectionName, id) => doc(db, 'users', 'alice', collectionName, id)

function mrBatch(db, operation = {}, settlement = {}) {
  const batch = writeBatch(db)
  batch.set(mrRef(db, 'paymentOperations', mrOperationId), mrOperation(operation))
  batch.update(mrRef(db, 'transactions', 'transaction-1'), mrSettlement(settlement))
  return batch.commit()
}

test('MR003-A accepts atomic settlement and preserves immutable operation', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  await assertSucceeds(mrBatch(db))
  const operation = mrRef(db, 'paymentOperations', mrOperationId)
  await assertSucceeds(getDoc(operation))
  await assertFails(updateDoc(operation, { amountCents: 1 }))
  await assertFails(deleteDoc(operation))
  await assertFails(mrBatch(db))
  await assertFails(updateDoc(mrRef(db, 'transactions', 'transaction-1'), { isPaid: false }))
})

test('MR003-A rejects orphan operation and orphan settlement', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  await assertFails(setDoc(mrRef(db, 'paymentOperations', mrOperationId), mrOperation()))
  await assertFails(updateDoc(mrRef(db, 'transactions', 'transaction-1'), mrSettlement()))
})

test('MR003-A rejects mismatched amount, revision, status and extra fields', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  await assertFails(mrBatch(db, { amountCents: 9999 }))
  await assertFails(mrBatch(db, { expectedRevision: 1 }))
  await assertFails(mrBatch(db, {}, { isPaid: false }))
  await assertFails(mrBatch(db, { unexpected: true }))
  await assertFails(mrBatch(db, { createdAt: Timestamp.fromMillis(0) }))
  const snapshot = await getDoc(mrRef(db, 'transactions', 'transaction-1'))
  assert.equal(snapshot.data().settlementRevision, undefined)
})

test('MR003-A isolates operations from other UIDs and anonymous clients', async () => {
  const alice = environment.authenticatedContext('alice').firestore()
  await assertSucceeds(mrBatch(alice))
  for (const db of [
    environment.authenticatedContext('bob').firestore(),
    environment.unauthenticatedContext().firestore(),
  ]) {
    await assertFails(getDoc(mrRef(db, 'paymentOperations', mrOperationId)))
    await assertFails(mrBatch(db))
  }
})

const mrSeed = (name, id, data) =>
  environment.withSecurityRulesDisabled((context) =>
    setDoc(mrRef(context.firestore(), name, id), data),
  )

test('MR003-C recusa mudar a situação fora do protocolo, inclusive em legados', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const tx = mrRef(db, 'transactions', 'transaction-1')
  for (const change of [
    { paymentStatus: 'paid', isPaid: true, paidAt: serverTimestamp() },
    { paymentStatus: 'pending' },
    { isPaid: true },
    { paidAt: serverTimestamp() },
    { settlementRevision: 1 },
  ]) {
    await assertFails(updateDoc(tx, change))
  }
  await assertSucceeds(updateDoc(tx, { description: 'Editado', amount: 90 }))
  await assertSucceeds(updateDoc(tx, { amount: 100 }))
  await assertSucceeds(mrBatch(db))
  await assertFails(updateDoc(tx, { paymentStatus: 'pending', isPaid: false, paidAt: null }))
  await assertSucceeds(updateDoc(tx, { description: 'Depois do pagamento' }))
})

test('MR003-C recusa data de pagamento futura na criação', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const create = (paidAt) =>
    setDoc(doc(collection(db, 'users', 'alice', 'transactions')), {
      type: 'expense',
      amount: 10,
      paymentStatus: 'paid',
      isPaid: true,
      paidAt,
    })
  const day = 86_400_000
  await assertSucceeds(create(serverTimestamp()))
  await assertSucceeds(create(null))
  await assertSucceeds(create(Timestamp.fromMillis(Date.now() - day)))
  await assertSucceeds(create(new Date().toISOString()))
  await assertSucceeds(create('2020-02-29T12:00:00Z'))
  await assertFails(create(Timestamp.fromMillis(Date.now() + 3_600_000)))
  await assertFails(create(new Date(Date.now() + 2 * day).toISOString()))
  await assertFails(create('9999-99-99T12:00:00Z'))
})

test('MR003-C exige protocolo em pagamento e estorno de fatura', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const event = (id, data) => setDoc(mrRef(db, 'invoiceEvents', id), data)
  await mrSeed('invoiceEvents', 'antigo', { type: 'payment', amount: 100 })
  const reversal = { type: 'reversal', amount: 100, reversesEventId: 'antigo' }

  await assertFails(event('solto', { type: 'payment', amount: 10 }))
  await assertFails(event('solto', reversal))
  await assertFails(event('estorno-antigo', { ...reversal, amount: 101 }))
  await assertFails(event('estorno-antigo', { ...reversal, amount: -1 }))
  await assertFails(event('estorno-ausente', { ...reversal, reversesEventId: 'ausente' }))
  await assertSucceeds(event('estorno-antigo', reversal))
  await assertFails(event('estorno-antigo', reversal))
  await assertFails(updateDoc(mrRef(db, 'invoiceEvents', 'antigo'), { amount: 1 }))

  await assertSucceeds(event('fechada', { type: 'closed', amount: 0 }))
  await assertSucceeds(event('ajuste', { type: 'adjustment', amount: 5 }))
  await assertFails(updateDoc(mrRef(db, 'invoiceEvents', 'ajuste'), { type: 'payment' }))
})

const mrEvent = (id, overrides = {}) => ({
  operationId: id,
  type: 'payment',
  amount: 100,
  cardId: 'card-1',
  invoiceKey: 'card-1_2026-12',
  invoiceMonth: '2026-12',
  createdAt: serverTimestamp(),
  ...overrides,
})

function mrEventBatch(db, id, reversal = false) {
  const batch = writeBatch(db)
  batch.set(
    mrRef(db, 'paymentOperations', id),
    mrOperation({
      operationId: id,
      kind: reversal ? 'invoice_reversal' : 'invoice_payment',
      targetId: id,
      targetStatus: 'recorded',
      result: {
        outcome: 'applied',
        before: null,
        after: mrEvent(id, reversal ? { type: 'reversal', reversesEventId: mrOperationId } : {}),
        newRevision: 0,
      },
    }),
  )
  batch.set(
    mrRef(db, 'invoiceEvents', id),
    mrEvent(id, reversal ? { type: 'reversal', reversesEventId: mrOperationId } : {}),
  )
  if (reversal) {
    batch.set(mrRef(db, 'paymentReversalClaims', mrOperationId), {
      operationId: id,
      createdAt: serverTimestamp(),
    })
  }
  return batch.commit()
}

test('MR003-A protects event creation and one full reversal per protected payment', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const reversal = '22222222-2222-4222-8222-222222222222'
  const second = '33333333-3333-4333-8333-333333333333'
  await assertFails(setDoc(mrRef(db, 'invoiceEvents', mrOperationId), mrEvent(mrOperationId)))
  await assertSucceeds(mrEventBatch(db, mrOperationId))
  await assertFails(mrEventBatch(db, mrOperationId))
  await assertFails(deleteDoc(mrRef(db, 'invoiceEvents', mrOperationId)))
  await assertSucceeds(mrEventBatch(db, reversal, true))
  await assertFails(mrEventBatch(db, second, true))
  await assertFails(deleteDoc(mrRef(db, 'paymentReversalClaims', mrOperationId)))
})

test('MR003-A.1 restores exact unknown snapshot only with original operation', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const tx = mrRef(db, 'transactions', 'transaction-1')
  const original = mrRef(db, 'paymentOperations', mrOperationId)
  await assertSucceeds(mrBatch(db))
  const saved = (await getDoc(original)).data()
  const id = '44444444-4444-4444-8444-444444444444'
  const undo = (overrides = {}) => {
    const batch = writeBatch(db)
    batch.set(
      mrRef(db, 'paymentOperations', id),
      mrOperation({
        operationId: id,
        targetStatus: 'unknown',
        expectedRevision: 1,
        undoOf: mrOperationId,
        result: {
          outcome: 'applied',
          before: saved.result.after,
          after: mrUnknown,
          newRevision: 2,
        },
        ...overrides,
      }),
    )
    batch.update(tx, {
      paymentStatus: deleteField(),
      isPaid: deleteField(),
      paidAt: deleteField(),
      settlementRevision: 2,
      lastSettlementOperationId: id,
    })
    return batch.commit()
  }
  await assertFails(undo({ undoOf: '55555555-5555-4555-8555-555555555555' }))
  await assertFails(undo({ undoOf: id }))
  await assertSucceeds(undo())
  assert.equal((await getDoc(tx)).data().paymentStatus, undefined)
  await assertFails(undo())
  assert.deepEqual((await getDoc(original)).data(), saved)
})

test('MR003-A.1 rejects forged prior state and protected string normalization', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const tx = mrRef(db, 'transactions', 'transaction-1')
  await assertFails(
    mrBatch(db, {
      result: {
        outcome: 'applied',
        before: mrPaid(Timestamp.fromMillis(0)),
        after: mrPaid(),
        newRevision: 1,
      },
    }),
  )
  await assertSucceeds(updateDoc(tx, { amount: '100' }))
  await assertFails(mrBatch(db))
  await assertFails(mrBatch(db, {}, { amount: 100 }))
  assert.equal((await getDoc(tx)).data().amount, '100')
})

test('MR003-A.1 accepts creation already paid with a past payment date', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const at = Timestamp.fromMillis(946684800000)
  const tx = mrRef(db, 'transactions', 'past-payment')
  const operation = mrRef(db, 'paymentOperations', mrOperationId)
  const batch = writeBatch(db)
  batch.set(
    operation,
    mrOperation({
      targetId: 'past-payment',
      result: { outcome: 'applied', before: null, after: mrPaid(at), newRevision: 1 },
    }),
  )
  batch.set(tx, { type: 'expense', amount: 100, ...mrSettlement({ paidAt: at }) })
  await assertSucceeds(batch.commit())
  const saved = (await getDoc(operation)).data()
  assert.deepEqual((await getDoc(tx)).data().paidAt, at)
  assert.deepEqual(saved.result.after.at, at)
  assert.ok(saved.createdAt.toMillis() > at.toMillis())
})

test('MR003-A.1 accepts past confirmation and rejects mismatched result date', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const at = Timestamp.fromMillis(946684800000)
  const result = { outcome: 'applied', before: mrUnknown, after: mrPaid(at), newRevision: 1 }
  await assertFails(mrBatch(db, { result }, { paidAt: Timestamp.fromMillis(0) }))
  await assertSucceeds(mrBatch(db, { result }, { paidAt: at }))
  const saved = (await getDoc(mrRef(db, 'paymentOperations', mrOperationId))).data()
  assert.deepEqual(saved.result.after.at, at)
  assert.deepEqual((await getDoc(mrRef(db, 'transactions', 'transaction-1'))).data().paidAt, at)
  assert.ok(saved.createdAt.toMillis() > at.toMillis())
})

test('MR003-A.1 rejects future payment dates even with matching result', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const at = Timestamp.fromMillis(Date.now() + 86400000)
  const operation = mrRef(db, 'paymentOperations', mrOperationId)
  const result = { outcome: 'applied', before: mrUnknown, after: mrPaid(at), newRevision: 1 }
  await assertFails(mrBatch(db, { result }, { paidAt: at }))
  const batch = writeBatch(db)
  batch.set(
    operation,
    mrOperation({ targetId: 'future-payment', result: { ...result, before: null } }),
  )
  batch.set(mrRef(db, 'transactions', 'future-payment'), {
    type: 'expense',
    amount: 100,
    ...mrSettlement({ paidAt: at }),
  })
  await assertFails(batch.commit())
  assert.equal((await getDoc(operation)).exists(), false)
  assert.equal((await getDoc(mrRef(db, 'transactions', 'future-payment'))).exists(), false)
})

test('MR003-A.1 undo restores the exact past payment date', async () => {
  const db = environment.authenticatedContext('alice').firestore()
  const tx = mrRef(db, 'transactions', 'transaction-1')
  const at = Timestamp.fromMillis(946684800000)
  const paid = mrPaid(at)
  const pending = { ...paid, status: 'pending', paid: false, at: null }
  await mrSeed('transactions', 'transaction-1', {
    type: 'expense',
    amount: 100,
    paymentStatus: 'paid',
    isPaid: true,
    paidAt: at,
  })
  await assertSucceeds(
    mrBatch(
      db,
      {
        targetStatus: 'pending',
        result: { outcome: 'applied', before: paid, after: pending, newRevision: 1 },
      },
      { paymentStatus: 'pending', isPaid: false, paidAt: null },
    ),
  )
  const id = '44444444-4444-4444-8444-444444444444'
  const undo = (date) => {
    const batch = writeBatch(db)
    batch.set(
      mrRef(db, 'paymentOperations', id),
      mrOperation({
        operationId: id,
        expectedRevision: 1,
        undoOf: mrOperationId,
        result: { outcome: 'applied', before: pending, after: mrPaid(date), newRevision: 2 },
      }),
    )
    batch.update(tx, {
      ...mrSettlement({ paidAt: date, settlementRevision: 2, lastSettlementOperationId: id }),
    })
    return batch.commit()
  }
  await assertFails(undo(Timestamp.fromMillis(0)))
  await assertSucceeds(undo(at))
  assert.deepEqual((await getDoc(tx)).data().paidAt, at)
  const saved = (await getDoc(mrRef(db, 'paymentOperations', id))).data()
  assert.deepEqual(saved.result.after.at, at)
})
