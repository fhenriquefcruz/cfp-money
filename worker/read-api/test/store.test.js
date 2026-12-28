import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const ENV = {
  FIREBASE_PROJECT_ID: 'demo',
  FIREBASE_WEB_API_KEY: 'publica',
  FIREBASE_APP_ID: '1:2:web:3',
  GOOGLE_CLIENT_EMAIL: 'conta@teste.invalid',
  GOOGLE_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  PILOT_UID: 'piloto',
}
const ID = `muse-${'0'.repeat(32)}`
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())

let calls
let refuse
let createStore

beforeEach(async () => {
  vi.resetModules()
  ;({ createStore } = await import('../src/store.js'))
  calls = []
  refuse = ''
  vi.stubGlobal('fetch', async (url, options) => {
    const step = /appcheck|identitytoolkit|firestore/.exec(new URL(url).hostname)[0]
    calls.push({
      step,
      url: String(url),
      ...options,
      body: options.body && JSON.parse(options.body),
    })
    if (step === refuse) return new Response('piloto@pessoal.invalid', { status: 401 })
    if (step === 'appcheck') return Response.json({ token: 'prova', ttl: '3600s' })
    if (step === 'identitytoolkit') return Response.json({ idToken: 'sessao' })
    return new Response('', { status: 404 })
  })
})
afterEach(() => vi.unstubAllGlobals())

test('prova a origem, entra só com a marca muse e reaproveita a sessão', async () => {
  expect(await createStore(ENV).exists(ID)).toBe(false)
  expect(await createStore(ENV).exists(ID)).toBe(false)
  expect(calls.map(({ step }) => step)).toEqual([
    'appcheck',
    'identitytoolkit',
    'firestore',
    'firestore',
  ])
  expect(claims(calls[0].body.customToken)).toMatchObject({ app_id: ENV.FIREBASE_APP_ID })
  expect(claims(calls[1].body.token)).toMatchObject({
    uid: 'piloto',
    claims: { muse: true, admin: false },
  })
  expect(calls[1].headers['x-firebase-appcheck']).toBe('prova')
  expect(calls[2].headers).toMatchObject({
    'x-firebase-appcheck': 'prova',
    authorization: 'Bearer sessao',
  })
})

test.each([
  ['appcheck', 'app-check (401)'],
  ['identitytoolkit', 'sign-in (401)'],
  ['firestore', 'database-read (401)'],
])('falha em %s diz só a etapa, e a próxima chamada tenta de novo', async (step, message) => {
  refuse = step
  await expect(createStore(ENV).exists(ID)).rejects.toThrow(message)
  refuse = ''
  expect(await createStore(ENV).exists(ID)).toBe(false)
})
