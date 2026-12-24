// Executa o serviço real de investimentos contra as regras, no Emulator.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDocs, setDoc } from 'firebase/firestore'
import { createServer } from 'vite'

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':')
const UID = 'alice'
const FIELDS = {
  name: 'CDB fictício',
  kind: 'fixed_income',
  institution: '',
  investedCents: 100_000,
  currentCents: 110_000,
  valuedAt: '2026-12-20',
  maturityDate: null,
}
let environment
let server
let service

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-cfp-money-investments',
    firestore: { host, port: Number(port), rules: await readFile('firestore.rules', 'utf8') },
  })
  globalThis.__INVESTMENT_TEST_DB__ = environment.authenticatedContext(UID).firestore()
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
            ? `export const db = globalThis.__INVESTMENT_TEST_DB__
               export const auth = { currentUser: { uid: '${UID}' } }`
            : null,
      },
    ],
  })
  service = await server.ssrLoadModule('/src/services/investments.js')
})

after(async () => {
  await server?.close()
  await environment?.cleanup()
})

beforeEach(() => environment.clearFirestore())

test('titular cria, movimenta, lista e exclui', async () => {
  const { id, revision } = await service.addInvestment(UID, FIELDS)
  await service.updateInvestment(UID, id, revision, { investedCents: 105_000 })

  const [saved] = await service.getInvestments(UID)
  assert.equal(saved.id, id)
  assert.equal(saved.revision, 1)
  assert.equal(saved.investedCents, 105_000)

  await service.deleteInvestment(UID, id)
  assert.deepEqual(await service.getInvestments(UID), [])
})

test('segundo aparelho com valores antigos não sobrescreve nem duplica o aporte', async () => {
  const { id } = await service.addInvestment(UID, FIELDS)
  const contribution = { investedCents: 105_000, currentCents: 115_000 }
  const results = await Promise.allSettled([
    service.updateInvestment(UID, id, 0, contribution),
    service.updateInvestment(UID, id, 0, contribution),
  ])

  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1)
  assert.match(results.find(({ reason }) => reason).reason.userMessage, /outra aba ou aparelho/)
  assert.equal((await service.getInvestments(UID))[0].revision, 1)
})

test('outra pessoa não lê nem grava', async () => {
  const { id } = await service.addInvestment(UID, FIELDS)
  const other = environment.authenticatedContext('bob').firestore()
  await assert.rejects(getDocs(collection(other, 'users', UID, 'investments')))
  await assert.rejects(setDoc(doc(other, 'users', UID, 'investments', id), FIELDS))
  await assert.rejects(service.getInvestments('bob'), /titular/)
})
