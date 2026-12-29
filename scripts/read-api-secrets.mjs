// Prepara os segredos da API de leitura para a publicação. Nunca imprime valores.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const sha256 = (text) => createHash('sha256').update(text).digest('hex')

export function buildReadApiSecrets(env) {
  let account
  try {
    account = JSON.parse(env.READ_API_GOOGLE_CREDENTIALS)
  } catch {
    throw new Error('READ_API_GOOGLE_CREDENTIALS precisa ser o arquivo JSON inteiro.')
  }
  if (account?.type !== 'service_account' || !account.client_email || !account.private_key) {
    throw new Error('READ_API_GOOGLE_CREDENTIALS não é uma chave de conta de serviço.')
  }
  if (account.project_id !== 'cfp-money') {
    throw new Error('A conta de serviço é de outro projeto do Google.')
  }
  // A conta dos e-mails pode gravar no banco; a desta API só pode ler.
  if (account.client_email === String(env.GOOGLE_CLIENT_EMAIL || '').trim()) {
    throw new Error('Use uma conta de serviço exclusiva desta API, não a dos e-mails.')
  }

  const uid = String(env.READ_API_PILOT_UID || '').trim()
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new Error('READ_API_PILOT_UID inválido.')

  const key = String(env.READ_API_KEY || '').trim()
  if (!/^[A-Za-z0-9_-]{32,200}$/.test(key)) {
    throw new Error('READ_API_KEY precisa ter de 32 a 200 letras, números, "-" ou "_".')
  }
  if (key.startsWith('teste_')) throw new Error('READ_API_KEY não pode ser a chave de teste.')

  // Cadastro é opcional. Sem a chave, "desligado" substitui o que já estiver no servidor.
  const writeKey = String(env.WRITE_API_KEY || '').trim()
  if (writeKey) {
    if (!/^[A-Za-z0-9_-]{32,200}$/.test(writeKey)) {
      throw new Error('WRITE_API_KEY precisa ter de 32 a 200 letras, números, "-" ou "_".')
    }
    if (writeKey === key || writeKey.startsWith('teste_')) {
      throw new Error('WRITE_API_KEY precisa ser diferente da chave de consulta e da de teste.')
    }
    for (const name of ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_APP_ID']) {
      if (!String(env[name] || '').trim()) throw new Error(`${name} falta para ligar o cadastro.`)
    }
  }

  return {
    GOOGLE_CLIENT_EMAIL: account.client_email,
    GOOGLE_PRIVATE_KEY: account.private_key,
    PILOT_UID: uid,
    API_KEY_SHA256: sha256(key),
    WRITE_API_KEY_SHA256: writeKey ? sha256(writeKey) : 'desligado',
    FIREBASE_WEB_API_KEY: writeKey ? String(env.VITE_FIREBASE_API_KEY).trim() : 'desligado',
    FIREBASE_APP_ID: writeKey ? String(env.VITE_FIREBASE_APP_ID).trim() : 'desligado',
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    writeFileSync(process.argv[2], JSON.stringify(buildReadApiSecrets(process.env)), {
      mode: 0o600,
    })
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
