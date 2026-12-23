// Checagem somente leitura: conta operações de pagamento gravadas sem `result`,
// o formato anterior ao MR003-A.1. Imprime apenas totais: os logs são públicos,
// então caminhos, UIDs, valores e mensagens da API nunca podem aparecer aqui.
import { createRequire } from 'node:module'

const project = 'cfp-money'
const limit = 5000

export function buildQuery() {
  return {
    structuredQuery: {
      select: { fields: [{ fieldPath: 'schemaVersion' }, { fieldPath: 'result.outcome' }] },
      from: [{ collectionId: 'paymentOperations', allDescendants: true }],
      limit,
    },
  }
}

export function summarize(rows) {
  if (!Array.isArray(rows)) throw new Error('Resposta inesperada do Firestore.')
  const documents = rows.filter((row) => row.document).map((row) => row.document.fields || {})
  if (documents.length >= limit) throw new Error('Limite de leitura atingido; contagem incompleta.')
  return {
    total: documents.length,
    withoutResult: documents.filter((fields) => !fields.result).length,
    otherSchemaVersion: documents.filter((fields) => fields.schemaVersion?.integerValue !== '1')
      .length,
  }
}

export async function count(token, base = 'https://firestore.googleapis.com', id = project) {
  const response = await fetch(`${base}/v1/projects/${id}/databases/(default)/documents:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildQuery()),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error(`Leitura recusada pelo Firestore: HTTP ${response.status}`)
  return summarize(await response.json())
}

if (process.argv[2] === 'run') {
  const { GoogleAuth } = createRequire(import.meta.url)('google-auth-library')
  const auth = new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/datastore'],
  })
  const totals = await count(await auth.getAccessToken())
  console.log(`Operações de pagamento: ${totals.total}`)
  console.log(`Sem o campo result (schema anterior): ${totals.withoutResult}`)
  console.log(`Com schemaVersion diferente de 1: ${totals.otherSchemaVersion}`)
  if (totals.withoutResult || totals.otherSchemaVersion) process.exitCode = 1
}
