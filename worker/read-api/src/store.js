// Acesso ao banco para o cadastro pelo assistente.
// Ler usa a conta de serviço; gravar usa uma sessão do titular marcada com `muse`, que passa pelas
// regras do Firestore. São elas que garantem: só cria, nunca altera nem apaga.
import { encodeFields, runQuery } from '../../email-notifications/src/firestore.js'
import { signJwt } from '../../email-notifications/src/googleAuth.js'

const SIGN_IN = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken'
const SIGN_IN_AUDIENCE =
  'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit'
const APP_CHECK = 'https://firebaseappcheck.googleapis.com/v1/projects'
const APP_CHECK_AUDIENCE =
  'https://firebaseappcheck.googleapis.com/google.firebase.appcheck.v1.TokenExchangeService'
const SESSION_MS = 50 * 60_000
const DOCUMENTS = 'databases/(default)/documents'

const equals = (field, value) => ({
  fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value },
})

// Guarda só a etapa e o código: a resposta do Google pode repetir dados da conta.
export class StepError extends Error {
  constructor(step, status) {
    super(`${step} (${status})`)
    this.step = step
    this.status = status
  }
}

async function exchange(env, step, url, body, headers = {}) {
  const response = await fetch(`${url}?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new StepError(step, response.status)
  return response.json()
}

const signed = (env, claims) => {
  const now = Math.floor(Date.now() / 1000)
  const account = env.GOOGLE_CLIENT_EMAIL
  return signJwt(env, { iss: account, sub: account, iat: now, exp: now + 300, ...claims })
}

// O App Check do projeto recusa quem não prova de onde vem. O servidor prova pela conta de serviço,
// como faz o Admin SDK; a proteção continua ligada para todo o resto.
async function openSession(env) {
  const { token: appCheck } = await exchange(
    env,
    'app-check',
    `${APP_CHECK}/${env.FIREBASE_PROJECT_ID}/apps/${env.FIREBASE_APP_ID}:exchangeCustomToken`,
    { customToken: await signed(env, { aud: APP_CHECK_AUDIENCE, app_id: env.FIREBASE_APP_ID }) },
  )
  const headers = { 'x-firebase-appcheck': appCheck }
  const { idToken } = await exchange(
    env,
    'sign-in',
    SIGN_IN,
    {
      token: await signed(env, {
        aud: SIGN_IN_AUDIENCE,
        uid: env.PILOT_UID,
        claims: { muse: true, admin: false },
      }),
      returnSecureToken: true,
    },
    headers,
  )
  return { ...headers, authorization: `Bearer ${idToken}` }
}

let cached = null

function sessionHeaders(env) {
  if (!cached || cached.expiresAt < Date.now()) {
    const headers = openSession(env)
    cached = { headers, expiresAt: Date.now() + SESSION_MS }
    // Falha não fica guardada: a próxima chamada tenta de novo.
    headers.catch(() => {
      cached = null
    })
  }
  return cached.headers
}

export function createStore(env, { session = sessionHeaders } = {}) {
  const user = `users/${encodeURIComponent(env.PILOT_UID)}`
  const root = `${env.FIRESTORE_URL || 'https://firestore.googleapis.com'}/v1/`
  const database = `projects/${env.FIREBASE_PROJECT_ID}/${DOCUMENTS}`
  const path = (id) => `${database}/users/${env.PILOT_UID}/transactions/${id}`
  const send = async (target, options = {}) =>
    fetch(root + target, {
      ...options,
      headers: { ...(await session(env)), 'content-type': 'application/json' },
    })
  const exists = async (id) => {
    const response = await send(path(id))
    if (response.status === 404) return false
    if (response.ok) return true
    throw new StepError('database-read', response.status)
  }

  return {
    async categories() {
      const from = [{ collectionId: 'categories' }]
      const lists = await Promise.all([
        runQuery(env, '', { from, where: equals('isDefault', { booleanValue: true }) }),
        runQuery(env, '', { from, where: equals('ownerUid', { stringValue: env.PILOT_UID }) }),
      ])
      return lists.flat()
    },
    creditCards: () => runQuery(env, user, { from: [{ collectionId: 'creditCards' }] }),
    // No app, a conta a pagar pode guardar o dia do cadastro em `date` e o vencimento em `dueDate`.
    async onDate(date) {
      const lists = await Promise.all(
        ['date', 'dueDate'].map((field) =>
          runQuery(env, user, {
            from: [{ collectionId: 'transactions' }],
            where: equals(field, { stringValue: date }),
            limit: 200,
          }),
        ),
      )
      return [...new Map(lists.flat().map((item) => [item.id, item])).values()]
    },
    async createdSince(start) {
      const items = await runQuery(env, user, {
        select: { fields: [{ fieldPath: 'origin' }] },
        from: [{ collectionId: 'transactions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'createdAt' },
            op: 'GREATER_THAN_OR_EQUAL',
            value: { timestampValue: start.toISOString() },
          },
        },
        limit: 1000,
      })
      return items.filter(({ origin }) => origin === 'muse').length
    },
    exists,
    // `true` quando gravou agora; `false` quando este mesmo rascunho já estava gravado.
    async create(id, entry) {
      if (await exists(id)) return false
      const { paidAt, ...fields } = entry
      const serverTime = (fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })
      const response = await send(`${database}:commit`, {
        method: 'POST',
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: path(id),
                fields: encodeFields(paidAt === null ? entry : fields),
              },
              currentDocument: { exists: false },
              // Pago agora usa a hora do servidor, como no app.
              updateTransforms: [
                serverTime('createdAt'),
                ...(paidAt ? [serverTime('paidAt')] : []),
              ],
            },
          ],
        }),
      })
      if (response.ok) return true
      if (await exists(id)) return false
      throw new StepError('database-write', response.status)
    },
  }
}
