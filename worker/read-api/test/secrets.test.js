import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { buildReadApiSecrets } from '../../../scripts/read-api-secrets.mjs'

const KEY = 'chave-ficticia-de-teste-com-mais-de-32-caracteres'
const account = (extra = {}) =>
  JSON.stringify({
    type: 'service_account',
    project_id: 'cfp-money',
    client_email: 'leitura@exemplo.invalid',
    private_key: 'chave-ficticia',
    ...extra,
  })
const env = (extra = {}) => ({
  READ_API_GOOGLE_CREDENTIALS: account(),
  READ_API_PILOT_UID: 'uid-ficticio',
  READ_API_KEY: KEY,
  GOOGLE_CLIENT_EMAIL: 'emails@exemplo.invalid',
  ...extra,
})

test('envia ao servidor só o resumo da chave', () => {
  const secrets = buildReadApiSecrets(env())
  expect(secrets).toEqual({
    GOOGLE_CLIENT_EMAIL: 'leitura@exemplo.invalid',
    GOOGLE_PRIVATE_KEY: 'chave-ficticia',
    PILOT_UID: 'uid-ficticio',
    API_KEY_SHA256: createHash('sha256').update(KEY).digest('hex'),
    WRITE_API_KEY_SHA256: 'desligado',
    FIREBASE_WEB_API_KEY: 'desligado',
    FIREBASE_APP_ID: 'desligado',
  })
  expect(JSON.stringify(secrets)).not.toContain(KEY)
})

test('liga o cadastro só com uma chave própria', () => {
  const WRITE_API_KEY = `gravar-${KEY}`
  const web = { VITE_FIREBASE_API_KEY: 'publica', VITE_FIREBASE_APP_ID: 'app' }
  const secrets = buildReadApiSecrets(env({ WRITE_API_KEY, ...web }))
  expect(secrets.WRITE_API_KEY_SHA256).toBe(
    createHash('sha256').update(WRITE_API_KEY).digest('hex'),
  )
  expect([secrets.FIREBASE_WEB_API_KEY, secrets.FIREBASE_APP_ID]).toEqual(['publica', 'app'])
  expect(JSON.stringify(secrets)).not.toContain(WRITE_API_KEY)
})

test.each([
  ['conta dos e-mails', { GOOGLE_CLIENT_EMAIL: 'leitura@exemplo.invalid' }, /exclusiva/],
  ['outro projeto', { READ_API_GOOGLE_CREDENTIALS: account({ project_id: 'x' }) }, /outro projeto/],
  ['arquivo incompleto', { READ_API_GOOGLE_CREDENTIALS: '{"type":' }, /JSON inteiro/],
  ['segredo ausente', { READ_API_GOOGLE_CREDENTIALS: undefined }, /JSON inteiro/],
  ['uid vazio', { READ_API_PILOT_UID: '' }, /PILOT_UID/],
  ['chave curta', { READ_API_KEY: 'curta' }, /32 a 200/],
  ['cadastro com a mesma chave', { WRITE_API_KEY: KEY, VITE_FIREBASE_API_KEY: 'x' }, /diferente/],
  ['chave de cadastro curta', { WRITE_API_KEY: 'curta' }, /WRITE_API_KEY/],
  ['sem a chave web', { WRITE_API_KEY: `g${KEY}` }, /VITE_FIREBASE_API_KEY/],
  ['chave de teste', { READ_API_KEY: `teste_${KEY}` }, /chave de teste/],
])('recusa %s sem mostrar o valor', (_name, extra, message) => {
  expect(() => buildReadApiSecrets(env(extra))).toThrow(message)
})
