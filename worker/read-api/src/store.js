// Acesso ao banco para o cadastro pelo assistente.
// Ler usa a conta de serviço; gravar usa uma sessão do titular marcada com `muse`, que passa pelas
// regras do Firestore. São elas que garantem: só cria, nunca altera nem apaga.
import { encodeFields, runQuery } from '../../email-notifications/src/firestore.js'
import { signJwt } from '../../email-notifications/src/googleAuth.js'

const AUDIENCE =
  'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit'
const SIGN_IN = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken'
const DOCUMENTS = 'databases/(default)/documents'

const equals = (field, value) => ({
  fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value },
})

async function assistantToken(env) {
  const now = Math.floor(Date.now() / 1000)
  const token = await signJwt(env, {
    iss: env.GOOGLE_CLIENT_EMAIL,
    sub: env.GOOGLE_CLIENT_EMAIL,
    aud: AUDIENCE,
    iat: now,
    exp: now + 300,
    uid: env.PILOT_UID,
    claims: { muse: true, admin: false },
  })
  const response = await fetch(`${SIGN_IN}?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, returnSecureToken: true }),
  })
  // Sem o corpo: a resposta do Google pode repetir dados da conta.
  if (!response.ok) throw new Error(`Sessão do assistente recusada (${response.status})`)
  return (await response.json()).idToken
}

export function createStore(env, { token = assistantToken } = {}) {
  const user = `users/${encodeURIComponent(env.PILOT_UID)}`
  const root = `${env.FIRESTORE_URL || 'https://firestore.googleapis.com'}/v1/`
  const database = `projects/${env.FIREBASE_PROJECT_ID}/${DOCUMENTS}`
  const path = (id) => `${database}/users/${env.PILOT_UID}/transactions/${id}`
  let session
  const send = async (target, options = {}) => {
    session ??= token(env)
    return fetch(root + target, {
      ...options,
      headers: { authorization: `Bearer ${await session}`, 'content-type': 'application/json' },
    })
  }
  const exists = async (id) => {
    const response = await send(path(id))
    if (response.status === 404) return false
    if (response.ok) return true
    throw new Error(`Leitura do assistente recusada (${response.status})`)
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
      throw new Error(`Gravação recusada (${response.status})`)
    },
  }
}
