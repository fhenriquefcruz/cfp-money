import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  assertMain,
  candidate,
  classify,
  loadBaseline,
  readLive,
  rulesApi,
  validatePromotion,
  verifyEvidence,
} from './firestore-rules-release-policy.mjs'

const mode = process.argv[2]
if (!['before', 'after', 'evidence'].includes(mode)) throw new Error('Invalid verification mode')
const baseline = loadBaseline()
await verifyEvidence(baseline)
if (mode === 'evidence') validatePromotion(process.env.RULES_PR_BASE_SHA, baseline)
if (mode !== 'evidence') {
  await assertMain()
  const require = createRequire(import.meta.url)
  const { GoogleAuth } = require('google-auth-library')
  const auth = new GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
  })
  const intended = readFileSync('firestore.rules', 'utf8')
  const live = await readLive(rulesApi(await auth.getAccessToken()))
  const state = classify(live, baseline, intended)
  console.log(`Live rules state: ${state}`)
  if (mode === 'after') {
    const next = candidate(
      live,
      intended,
      process.env.GITHUB_SHA,
      process.env.GITHUB_RUN_ID,
      Number(process.env.GITHUB_RUN_ATTEMPT),
    )
    // The candidate is not approved until the entire run succeeds and a PR is reviewed.
    if (state === 'pending-promotion' || !baseline.metadata.rulesetName) {
      mkdirSync('baseline-candidate')
      writeFileSync('baseline-candidate/firestore-rules-baseline.rules', intended, { flag: 'wx' })
      writeFileSync(
        'baseline-candidate/firestore-rules-baseline.json',
        JSON.stringify(next.metadata, null, 2) + '\n',
        { flag: 'wx' },
      )
    }
    console.log('Verified: Firestore rules match reviewed source')
  }
}
