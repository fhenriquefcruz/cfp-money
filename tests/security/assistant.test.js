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
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':')
const ID = `muse-${'a'.repeat(32)}`

let environment

// O dono da conta também é administrador: a sessão do assistente não pode herdar isso.
const assistant = (claims = {}) =>
  environment.authenticatedContext('alice', { muse: true, admin: true, ...claims }).firestore()
const owner = () => environment.authenticatedContext('alice').firestore()
const entry = (database, id = ID, uid = 'alice') => doc(database, 'users', uid, 'transactions', id)
const valid = (extra = {}) => ({
  origin: 'muse',
  type: 'expense',
  isSavings: false,
  amount: 85,
  description: 'Mercado',
  categoryId: 'food',
  categoryName: 'Alimentação',
  categoryColor: '#ffffff',
  categoryIcon: '🍕',
  paymentMethod: 'pix',
  notes: '',
  isRecurring: false,
  date: '2026-12-28',
  dueDate: '',
  paymentStatus: 'paid',
  isPaid: true,
  paidAt: serverTimestamp(),
  createdAt: serverTimestamp(),
  ...extra,
})

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-cfp-money-assistant',
    firestore: { host, port: Number(port), rules: await readFile('firestore.rules', 'utf8') },
  })
})

after(() => environment?.cleanup())

beforeEach(async () => {
  await environment.clearFirestore()
  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore()
    await setDoc(doc(database, 'users', 'alice'), { email: 'alice@example.com' })
    await setDoc(entry(database, 'antigo'), { description: 'Privado', amount: 1 })
    await setDoc(doc(database, 'users', 'alice', 'goals', 'meta'), { name: 'Meta' })
    await setDoc(doc(database, 'categories', 'food'), { name: 'Alimentação', isDefault: true })
    await setDoc(doc(database, 'supportRequests', 'pedido'), { uid: 'alice' })
  })
})

test('o assistente cria e relê só o que criou; a dona continua no controle', async () => {
  const database = assistant()
  assert.equal((await assertSucceeds(getDoc(entry(database)))).exists(), false)
  await assertSucceeds(setDoc(entry(database), valid()))
  assert.equal((await assertSucceeds(getDoc(entry(database)))).data().origin, 'muse')

  await assertSucceeds(getDoc(entry(owner())))
  await assertSucceeds(updateDoc(entry(owner()), { description: 'Corrigido' }))
  await assertSucceeds(deleteDoc(entry(owner())))
})

test('o assistente não altera, não apaga e não lê o resto', async () => {
  const database = assistant()
  await setDoc(entry(database), valid())
  await assertFails(setDoc(entry(database), valid({ amount: 1 })))
  await assertFails(updateDoc(entry(database), { description: 'x' }))
  await assertFails(deleteDoc(entry(database)))
  await assertFails(getDoc(entry(database, 'antigo')))
  await assertFails(updateDoc(entry(database, 'antigo'), { amount: 2 }))
  await assertFails(deleteDoc(entry(database, 'antigo')))
  await assertFails(getDocs(collection(database, 'users', 'alice', 'transactions')))
  await assertFails(getDoc(doc(database, 'users', 'alice')))
  await assertFails(updateDoc(doc(database, 'users', 'alice'), { blocked: true }))
  await assertFails(getDoc(doc(database, 'users', 'alice', 'goals', 'meta')))
  await assertFails(setDoc(doc(database, 'users', 'alice', 'goals', 'nova'), { name: 'x' }))
  await assertFails(getDoc(doc(database, 'categories', 'food')))
  await assertFails(
    setDoc(doc(database, 'categories', 'x'), {
      name: 'x',
      type: 'expense',
      isDefault: false,
      ownerUid: 'alice',
    }),
  )
  await assertFails(getDoc(doc(database, 'supportRequests', 'pedido')))
  await assertFails(getDoc(doc(database, 'adminAudit', 'x')))
})

test('o assistente só escreve na própria conta e com a marca verdadeira', async () => {
  await assertFails(setDoc(entry(assistant(), ID, 'bob'), valid()))
  await assertFails(setDoc(entry(assistant({ muse: false })), valid()))
  await assertFails(getDoc(entry(assistant({ muse: false }), 'antigo')))
})

test('aceita os formatos previstos', async () => {
  const pending = { paymentStatus: 'pending', isPaid: false, paidAt: null }
  const card = {
    paymentMethod: 'credit_card',
    isCreditPurchase: true,
    cardMode: 'direct',
    cardId: '',
    cardName: 'Roxo',
    cardLast4: '',
    date: '2027-01-10',
    dueDate: '2027-01-10',
    purchaseDate: '2026-12-28',
    originalPurchaseDate: '2026-12-28',
  }
  const purchase = valid({ ...pending, ...card })
  const cases = [valid({ type: 'income' }), valid({ ...pending, dueDate: '2027-01-05' }), purchase]
  for (const [index, data] of cases.entries()) {
    await assertSucceeds(setDoc(entry(assistant(), `muse-${String(index).repeat(32)}`), data))
  }
})

const without = (field) => {
  const data = valid()
  delete data[field]
  return data
}

test('recusa lançamento fora do previsto', async () => {
  const past = Timestamp.fromMillis(Date.now() - 86_400_000)
  const cases = [
    without('origin'),
    without('createdAt'),
    without('categoryId'),
    without('paymentStatus'),
    valid({ origin: 'web' }),
    valid({ type: 'transfer' }),
    valid({ isSavings: true }),
    valid({ amount: 0 }),
    valid({ amount: -5 }),
    valid({ amount: 1_000_001 }),
    valid({ amount: '85' }),
    valid({ description: '' }),
    valid({ description: 'x'.repeat(121) }),
    valid({ notes: 'texto' }),
    valid({ date: '28/12/2026' }),
    valid({ paymentMethod: 'cheque' }),
    valid({ paymentStatus: 'cancelled' }),
    valid({ paidAt: past }),
    valid({ createdAt: past }),
    valid({ accountId: 'conta' }),
    valid({ settlementRevision: 1 }),
    valid({ isInstallment: true }),
    valid({ description: '   ' }),
    valid({ date: '2026-99-99' }),
    valid({ dueDate: 5 }),
    valid({ purchaseDate: 5 }),
    valid({ cardId: { a: 1 } }),
    valid({ categoryColor: ['x'] }),
    valid({ categoryIcon: 'x'.repeat(41) }),
    valid({ cardName: 'x'.repeat(121) }),
    valid({ isPaid: false }),
    valid({ paidAt: null }),
    valid({ paymentStatus: 'pending' }),
    valid({ paymentMethod: 'credit_card' }),
    valid({ isCreditPurchase: true }),
    valid({ type: 'income', paymentMethod: 'credit_card', isCreditPurchase: true }),
  ]
  for (const data of cases) await assertFails(setDoc(entry(assistant()), data))
  await assertFails(setDoc(entry(assistant(), 'antigo-2'), valid()))
})
