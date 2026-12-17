// Safety gate for publishing the checked-in Firestore rules without overwriting
// unexpected Console changes. Read-only check before and after Firebase Rules API deployment.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { GoogleAuth } = require('google-auth-library')

const mode = process.argv[2]
if (!['before', 'after'].includes(mode)) throw new Error('Expected before or after')
const normalize = (input) =>
  String(input || '')
    .replace(/\r\n/g, '\n')
    .trim()
const intended = normalize(readFileSync('firestore.rules', 'utf8'))
// Conjunto exato confirmado em produção antes da Fase 57; permite refazer
// uma publicação bloqueada pela CLI sem ignorar mudanças externas.
const priorVerified = [
  'scripts/firestore-rules-pre-attachments.rules',
  // Regras exatas da main antes da fase 1.1 (Contas). Necessário também
  // aqui para o workflow_dispatch posterior à correção: nesse ponto
  // HEAD^ já contém as regras novas e não serve mais como baseline.
  'scripts/firestore-rules-pre-accounts.rules',
  // Baseline pos-1.1: f23fad31d4315c8bc60f8b82604b9cc7b00875f1 (run 50053735712).
  'scripts/firestore-rules-pre-1.2.rules',
].map((file) => normalize(readFileSync(file, 'utf8')))
const baseline =
  mode === 'before'
    ? normalize(execFileSync('git', ['show', 'HEAD^:firestore.rules'], { encoding: 'utf8' }))
    : intended

const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
})
const token = await auth.getAccessToken()

async function getRules(url) {
  const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token } })
  if (!response.ok) throw new Error('Firebase Rules API returned HTTP ' + response.status)
  return response.json()
}

const release = await getRules(
  'https://firebaserules.googleapis.com/v1/projects/cfp-money/releases/cloud.firestore',
)
if (!/^projects\/cfp-money\/rulesets\//.test(release.rulesetName || '')) {
  throw new Error('Unexpected Firebase project or ruleset')
}
const result = await getRules('https://firebaserules.googleapis.com/v1/' + release.rulesetName)
const live = normalize(
  result.source?.files?.find((file) => /firestore\.rules$/.test(file.name || ''))?.content ||
    result.source?.files?.[0]?.content,
)
if (!live) throw new Error('Could not read published Firestore rules')

if (mode === 'before') {
  if (live !== baseline && !priorVerified.includes(live) && live !== intended) {
    throw new Error('Live Firebase rules diverged from main baseline; deployment blocked')
  }
  console.log('Guard: live rules match an exact audited baseline or the intended release.')
} else {
  if (live !== intended) throw new Error('Post-deployment rules do not match repository content')
  console.log('Verified: Firestore rules were published and match the reviewed source.')
}
