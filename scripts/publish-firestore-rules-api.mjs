import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  assertMain,
  loadBaseline,
  publish,
  rulesApi,
  verifyEvidence,
} from './firestore-rules-release-policy.mjs'

if (process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.RULES_MODE !== 'publish') {
  throw new Error('Explicit publication dispatch required')
}
const baseline = loadBaseline()
await verifyEvidence(baseline)
await assertMain()
const require = createRequire(import.meta.url)
const { GoogleAuth } = require('google-auth-library')
const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
})
const result = await publish(
  rulesApi(await auth.getAccessToken()),
  baseline,
  readFileSync('firestore.rules', 'utf8'),
  assertMain,
)
console.log(`Publication result: ${result}`)
