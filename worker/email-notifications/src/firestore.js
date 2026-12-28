import { getGoogleAccessToken } from './googleAuth.js'

// Cada valor do Firestore vem como { tipo: valor }. A leitura é direta porque roda uma vez por
// campo de cada lançamento, e o plano grátis limita o processamento por chamada.
function decodeValue(value = {}) {
  for (const type in value) {
    switch (type) {
      case 'stringValue':
      case 'booleanValue':
      case 'timestampValue':
        return value[type]
      case 'integerValue':
      case 'doubleValue':
        return Number(value[type])
      case 'arrayValue':
        return (value.arrayValue.values || []).map(decodeValue)
      case 'mapValue':
        return decodeFields(value.mapValue.fields)
      default:
        return null
    }
  }
  return null
}

function decodeFields(fields = {}, target = {}) {
  for (const key in fields) target[key] = decodeValue(fields[key])
  return target
}

function encodeValue(value) {
  if (value == null) return { nullValue: null }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() }
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map(encodeValue),
      },
    }
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value }
  }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  }
  if (typeof value === 'object') {
    return {
      mapValue: {
        fields: encodeFields(value),
      },
    }
  }
  return { stringValue: String(value) }
}

export function encodeFields(data = {}) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encodeValue(value)]))
}

function documentId(name) {
  return String(name || '')
    .split('/')
    .pop()
}

export function decodeDocument(document) {
  return decodeFields(document.fields, {
    id: documentId(document.name),
    name: document.name,
    createTime: document.createTime,
    updateTime: document.updateTime,
  })
}

function base(env) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    env.FIREBASE_PROJECT_ID,
  )}/databases/(default)/documents`
}

async function request(env, path, options = {}) {
  const token = await getGoogleAccessToken(env)
  const response = await fetch(`${base(env)}${path.startsWith(':') ? '' : '/'}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
  })

  return response
}

export async function getDocument(env, path) {
  const response = await request(env, path.split('/').map(encodeURIComponent).join('/'))

  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Firestore GET ${path} falhou (${response.status}): ${await response.text()}`)
  }

  return decodeDocument(await response.json())
}

export async function listCollection(env, path, { limit = 2000 } = {}) {
  const items = []
  let pageToken = ''

  while (items.length < limit) {
    const separator = path.includes('?') ? '&' : '?'
    const query = new URLSearchParams({
      pageSize: String(Math.min(1000, limit - items.length)),
      prettyPrint: 'false',
    })
    if (pageToken) {
      query.set('pageToken', pageToken)
    }

    const response = await request(env, `${path}${separator}${query.toString()}`)

    if (response.status === 404) return []
    if (!response.ok) {
      throw new Error(
        `Firestore LIST ${path} falhou (${response.status}): ${await response.text()}`,
      )
    }

    const data = await response.json()
    items.push(...(data.documents || []).map(decodeDocument))

    if (!data.nextPageToken) break
    pageToken = data.nextPageToken
  }

  return items
}

// `parent` vazio consulta as coleções da raiz.
export async function runQuery(env, parent, structuredQuery) {
  const response = await request(env, `${parent}:runQuery`, {
    method: 'POST',
    body: JSON.stringify({ structuredQuery }),
  })
  if (!response.ok) throw new Error(`Firestore QUERY falhou (${response.status})`)
  return (await response.json())
    .filter((row) => row.document)
    .map((row) => decodeDocument(row.document))
}

export async function patchDocument(env, path, data, fieldPaths = Object.keys(data)) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  const query = new URLSearchParams()

  for (const field of fieldPaths) {
    query.append('updateMask.fieldPaths', field)
  }

  const response = await request(env, `${encodedPath}?${query.toString()}`, {
    method: 'PATCH',
    body: JSON.stringify({
      fields: encodeFields(data),
    }),
  })

  if (!response.ok) {
    throw new Error(`Firestore PATCH ${path} falhou (${response.status}): ${await response.text()}`)
  }

  return decodeDocument(await response.json())
}

export async function createOrReplaceDocument(env, path, data) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')

  const response = await request(env, encodedPath, {
    method: 'PATCH',
    body: JSON.stringify({
      fields: encodeFields(data),
    }),
  })

  if (!response.ok) {
    throw new Error(`Firestore WRITE ${path} falhou (${response.status}): ${await response.text()}`)
  }

  return decodeDocument(await response.json())
}

export async function hashKey(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function deleteDocument(env, path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')

  const response = await request(env, encodedPath, { method: 'DELETE' })

  if (response.status !== 404 && !response.ok) {
    throw new Error(
      `Firestore DELETE ${path} falhou (${response.status}): ${await response.text()}`,
    )
  }
}
