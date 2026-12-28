import { generateKeyPairSync } from 'node:crypto'
import { afterEach, expect, test, vi } from 'vitest'
import { decodeDocument, listCollection } from '../../email-notifications/src/firestore.js'

afterEach(() => vi.unstubAllGlobals())

test('converte todos os tipos de valor do Firestore', () => {
  expect(
    decodeDocument({
      name: 'projects/p/databases/(default)/documents/users/u/transactions/abc',
      createTime: 'c',
      updateTime: 'u',
      fields: {
        texto: { stringValue: '' },
        sim: { booleanValue: false },
        inteiro: { integerValue: '12' },
        decimal: { doubleValue: 1.5 },
        data: { timestampValue: '2026-01-01T00:00:00Z' },
        nulo: { nullValue: null },
        lista: { arrayValue: { values: [{ integerValue: '1' }, { stringValue: 'a' }] } },
        vazia: { arrayValue: {} },
        mapa: { mapValue: { fields: { dentro: { booleanValue: true } } } },
        semCampos: { mapValue: {} },
        outro: { referenceValue: 'x' },
        semTipo: {},
      },
    }),
  ).toEqual({
    id: 'abc',
    name: 'projects/p/databases/(default)/documents/users/u/transactions/abc',
    createTime: 'c',
    updateTime: 'u',
    texto: '',
    sim: false,
    inteiro: 12,
    decimal: 1.5,
    data: '2026-01-01T00:00:00Z',
    nulo: null,
    lista: [1, 'a'],
    vazia: [],
    mapa: { dentro: true },
    semCampos: {},
    outro: null,
    semTipo: null,
  })
})

test('consultas simultâneas autenticam uma vez só, e uma falha não fica guardada', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const env = {
    FIREBASE_PROJECT_ID: 'p',
    GOOGLE_CLIENT_EMAIL: 'conta@teste.invalid',
    GOOGLE_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }
  const calls = { token: 0, list: 0 }
  let refuse = true
  vi.stubGlobal('fetch', async (url) => {
    if (String(url).includes('oauth2')) {
      calls.token += 1
      return refuse
        ? new Response('negado', { status: 401 })
        : Response.json({ access_token: 't', expires_in: 3600 })
    }
    calls.list += 1
    return Response.json({ documents: [{ name: 'a/b', fields: {} }] })
  })

  await expect(listCollection(env, 'users/u/a')).rejects.toThrow('Google OAuth falhou (401)')
  refuse = false
  const lists = await Promise.all(
    ['a', 'b', 'c'].map((name) => listCollection(env, `users/u/${name}`)),
  )
  expect(lists.map((items) => items[0].id)).toEqual(['b', 'b', 'b'])
  expect(calls).toEqual({ token: 2, list: 3 })
})
