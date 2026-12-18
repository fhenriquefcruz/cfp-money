// Offline tests: injected API, no credentials or network.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import {
  candidate,
  classify,
  hash,
  loadBaseline,
  normalize,
  publish,
  readLive,
  releaseName,
  validateBaseline,
  verifyEvidence,
  workflow,
} from './firestore-rules-release-policy.mjs'

const old = 'rules old'
const intended = 'rules new'
const sha = 'a'.repeat(40)
const name = 'projects/cfp-money/rulesets/old'
const nextName = 'projects/cfp-money/rulesets/new'
const metadata = {
  schemaVersion: 1,
  projectId: 'cfp-money',
  release: 'cloud.firestore',
  sourceCommit: sha,
  normalizedSha256: hash(old),
  rulesetName: name,
  verification: { workflowRunId: '123', runAttempt: 1 },
}
const baseline = validateBaseline(old, metadata)
const checkMain = async () => {}

function mock(source = old, scenario = '') {
  let current = name
  let created = false
  const writes = []
  const request = async (path, method = 'GET', body) => {
    if (scenario === 'offline') throw new Error('API unavailable')
    if (method !== 'GET') writes.push(method)
    if (method === 'POST') {
      assert.equal(body.source.files[0].content, intended)
      created = true
      return { name: nextName }
    }
    if (method === 'PATCH') {
      assert.equal(body.release.rulesetName, nextName)
      current = nextName
      source = scenario === 'bad-after' ? 'wrong' : intended
      return {}
    }
    if (path === releaseName) {
      if (created && scenario === 'race') current = 'projects/cfp-money/rulesets/external'
      return { name: releaseName, rulesetName: current }
    }
    const files = [{ name: 'firestore.rules', content: source }]
    if (scenario === 'multiple') files.push({ name: 'other.rules', content: source })
    return { name: current, source: { files } }
  }
  return { request, writes }
}

function evidence(overrides = {}, steps = true) {
  return async (path) =>
    path.endsWith('jobs?per_page=100')
      ? {
          jobs: [
            {
              name: 'verify',
              conclusion: 'success',
              steps: steps
                ? [{ name: 'Verify deployed rules match source', conclusion: 'success' }]
                : [],
            },
          ],
        }
      : {
          id: 123,
          run_attempt: 1,
          head_sha: sha,
          head_branch: 'main',
          path: workflow,
          status: 'completed',
          conclusion: 'success',
          event: 'workflow_dispatch',
          ...overrides,
        }
}

test('checked-in baseline has valid content and metadata', () => {
  const checkedIn = loadBaseline()
  assert.equal(hash(checkedIn.source), checkedIn.metadata.normalizedSha256)
})
test('normalization preserves CRLF equivalence', () => {
  assert.equal(hash('a\r\nb\n'), hash('a\nb'))
  assert.throws(() => normalize(''))
})
for (const [label, change] of [
  ['hash', { normalizedSha256: 'bad' }],
  ['project', { projectId: 'other' }],
  ['sha', { sourceCommit: 'bad' }],
  ['missing evidence', { verification: undefined }],
  ['missing ruleset', { rulesetName: undefined }],
]) {
  test(`reject invalid ${label}`, () => {
    assert.throws(() => validateBaseline(old, { ...metadata, ...change }))
  })
}
test('verified source and run accepted', async () => {
  await verifyEvidence(baseline, evidence(), () => old)
})
for (const [label, change] of [
  ['failed run', { conclusion: 'failure' }],
  ['wrong branch', { head_branch: 'feature' }],
  ['wrong sha', { head_sha: 'b'.repeat(40) }],
  ['wrong attempt', { run_attempt: 2 }],
  ['wrong workflow', { path: 'other.yml' }],
  ['historical push run', { event: 'push' }],
]) {
  test(`reject ${label}`, async () => {
    await assert.rejects(verifyEvidence(baseline, evidence(change), () => old))
  })
}
test('reject missing post-deploy step', async () => {
  await assert.rejects(verifyEvidence(baseline, evidence({}, false), () => old))
})
test('reject mismatched source commit content', async () => {
  await assert.rejects(verifyEvidence(baseline, evidence(), () => intended))
})
test('reject unavailable evidence', async () => {
  await assert.rejects(
    verifyEvidence(
      baseline,
      async () => {
        throw new Error('offline')
      },
      () => old,
    ),
  )
})
for (const [label, source, scenario, expected, writes] of [
  ['valid transition', old, '', 'published', ['POST', 'PATCH']],
  ['pending promotion', intended, '', 'pending-promotion', []],
  ['external divergence', 'external', '', null, []],
  ['historical baseline', 'older', '', null, []],
  ['race', old, 'race', null, ['POST']],
  ['post-deploy mismatch', old, 'bad-after', null, ['POST', 'PATCH']],
  ['API unavailable', old, 'offline', null, []],
  ['ambiguous source', old, 'multiple', null, []],
]) {
  test(label, async () => {
    const api = mock(source, scenario)
    const result = publish(api.request, baseline, intended, checkMain)
    if (expected) assert.equal(await result, expected)
    else await assert.rejects(result)
    assert.deepEqual(api.writes, writes)
  })
}
test('already current: no writes', async () => {
  const api = mock()
  assert.equal(await publish(api.request, baseline, old, checkMain), 'current')
  assert.deepEqual(api.writes, [])
})
test('new desired source while previous promotion pending: no writes', async () => {
  const api = mock(intended)
  await assert.rejects(publish(api.request, baseline, 'third version', checkMain))
  assert.deepEqual(api.writes, [])
})
test('reject same content with external ruleset identity', () => {
  assert.throws(() => classify({ name: nextName, source: old }, baseline, intended))
})
test('bootstrap requires promotion before new publication', async () => {
  const initial = validateBaseline(old, {
    ...metadata,
    sourceCommit: '6e3d8c0bbaf3e71effb1d39c276e2834a5812516',
    rulesetName: undefined,
    verification: { workflowRunId: '50148493934', runAttempt: 1 },
  })
  const api = mock(initial.source)
  await assert.rejects(publish(api.request, initial, intended, checkMain), /Bootstrap/)
  assert.deepEqual(api.writes, [])
})
test('stale main prevents writes', async () => {
  const api = mock()
  await assert.rejects(
    publish(api.request, baseline, intended, async () => {
      throw new Error('stale')
    }),
  )
  assert.deepEqual(api.writes, [])
})
test('candidate generated only for matching live source', async () => {
  const api = mock(intended)
  const live = await readLive(api.request)
  const next = candidate(live, intended, sha, '123', 1)
  assert.equal(next.metadata.normalizedSha256, hash(intended))
  assert.throws(() => candidate(live, old, sha, '123', 1))
  assert.deepEqual(api.writes, [])
})

test('publisher CLI rejects execution without explicit dispatch', () => {
  const result = spawnSync(process.execPath, ['scripts/publish-firestore-rules-api.mjs'], {
    env: {},
    encoding: 'utf8',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Explicit publication dispatch required/)
})

test('stale main after ruleset creation prevents release update', async () => {
  const api = mock()
  let checks = 0
  await assert.rejects(
    publish(api.request, baseline, intended, async () => {
      if (++checks === 2) throw new Error('stale')
    }),
  )
  assert.deepEqual(api.writes, ['POST'])
})
