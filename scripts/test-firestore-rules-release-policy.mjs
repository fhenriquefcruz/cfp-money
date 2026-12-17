// Offline integration tests for the actual release scripts. Never use real ADC.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const publisher = 'publish-firestore-rules-api.mjs'
const verifier = 'verify-firestore-rules-release.mjs'
const baseline = 'firestore-rules-pre-1.2.rules'
const files = [
  publisher,
  verifier,
  baseline,
  'firestore-rules-pre-attachments.rules',
  'firestore-rules-pre-accounts.rules',
]
const intended = readFileSync(join(root, 'firestore.rules'), 'utf8')
const prior = readFileSync(join(root, 'scripts', baseline), 'utf8')
assert.notEqual(prior.trim(), intended.trim())

function run(script, mode, live, scenario = 'normal') {
  const dir = mkdtempSync(join(tmpdir(), 'mr-rules-test-'))
  try {
    mkdirSync(join(dir, 'scripts'))
    mkdirSync(join(dir, 'node_modules', 'google-auth-library'), { recursive: true })
    for (const file of files) copyFileSync(join(root, 'scripts', file), join(dir, 'scripts', file))
    writeFileSync(join(dir, 'firestore.rules'), intended)
    writeFileSync(
      join(dir, 'node_modules/google-auth-library/index.js'),
      `exports.GoogleAuth = class { async getAccessToken() { return 'offline-test-token' } }`,
    )
    // Model a corrective merge: HEAD^ already has the intended rules, not the live baseline.
    writeFileSync(join(dir, 'git'), '#!/bin/sh\ncat firestore.rules\n', { mode: 0o700 })
    writeFileSync(join(dir, 'fixture.json'), JSON.stringify({ live, intended, scenario }))
    writeFileSync(
      join(dir, 'mock.mjs'),
      `
      import { readFileSync, appendFileSync } from 'node:fs'
      const f = JSON.parse(readFileSync('fixture.json', 'utf8'))
      const prefix = 'projects/cfp-money/rulesets/'
      let name = prefix + 'old', source = f.live, created = false
      globalThis.fetch = async (url, options = {}) => {
        const method = options.method || 'GET'
        const path = String(url).replace('https://firebaserules.googleapis.com/v1/', '')
        appendFileSync('calls.log', method + ' ' + path + '\\n')
        let data
        if (method === 'GET' && path === 'projects/cfp-money/releases/cloud.firestore') {
          if (created && f.scenario === 'race') { name = prefix + 'external'; source = 'external change' }
          data = { rulesetName: name }
        } else if (method === 'GET' && path === name) {
          data = { source: { files: [{ name: 'firestore.rules', content: source }] } }
        } else if (method === 'POST' && path === 'projects/cfp-money/rulesets') {
          if (JSON.parse(options.body).source.files[0].content !== f.intended) throw Error('wrong source')
          created = true; data = { name: prefix + 'new' }
        } else if (method === 'PATCH' && path === 'projects/cfp-money/releases/cloud.firestore') {
          if (!created || JSON.parse(options.body).release.rulesetName !== prefix + 'new') throw Error('wrong release')
          name = prefix + 'new'; source = f.scenario === 'bad-after' ? 'wrong published content' : f.intended; data = {}
        } else { throw Error('unexpected mock request: ' + method + ' ' + path) }
        return { ok: true, json: async () => data }
      }
    `,
    )
    const result = spawnSync(
      process.execPath,
      ['--import', './mock.mjs', 'scripts/' + script, ...(mode ? [mode] : [])],
      {
        cwd: dir,
        env: { PATH: dir + ':/usr/bin:/bin' },
        encoding: 'utf8',
        timeout: 10000,
      },
    )
    assert.ifError(result.error)
    const calls = readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n')
    return {
      status: result.status,
      output: result.stdout + result.stderr,
      writes: calls.filter((c) => /^(POST|PATCH) /.test(c)).map((c) => c.split(' ')[0]),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

for (const [label, script, mode, live, scenario, status, writes, message] of [
  [
    'before accepts pre-1.2 even after corrective merge',
    verifier,
    'before',
    prior,
    'normal',
    0,
    [],
    /Guard:/,
  ],
  [
    'publisher accepts pre-1.2 and verifies publication',
    publisher,
    null,
    prior,
    'normal',
    0,
    ['POST', 'PATCH'],
    /publicadas e verificadas/,
  ],
  [
    'before rejects external divergence',
    verifier,
    'before',
    prior + '\n// external',
    'normal',
    1,
    [],
    /diverged/,
  ],
  [
    'publisher rejects external divergence',
    publisher,
    null,
    prior + '\n// external',
    'normal',
    1,
    [],
    /baseline aprovado/,
  ],
  ['publisher is idempotent', publisher, null, intended, 'normal', 0, [], /nenhuma alteração/],
  [
    'publisher blocks release change after creation',
    publisher,
    null,
    prior,
    'race',
    1,
    ['POST'],
    /mudaram durante/,
  ],
  [
    'publisher detects post-publication mismatch',
    publisher,
    null,
    prior,
    'bad-after',
    1,
    ['POST', 'PATCH'],
    /não correspondem/,
  ],
  ['after accepts intended rules', verifier, 'after', intended, 'normal', 0, [], /Verified:/],
  ['after rejects old baseline', verifier, 'after', prior, 'normal', 1, [], /do not match/],
  [
    'publisher accepts normalized CRLF baseline',
    publisher,
    null,
    prior.replace(/\n/g, '\r\n'),
    'normal',
    0,
    ['POST', 'PATCH'],
    /publicadas e verificadas/,
  ],
]) {
  test(label, () => {
    const result = run(script, mode, live, scenario)
    assert.equal(result.status, status, result.output)
    assert.deepEqual(result.writes, writes)
    assert.match(result.output, message)
  })
}
