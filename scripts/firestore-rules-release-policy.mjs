import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

export const project = 'cfp-money'
export const releaseName = `projects/${project}/releases/cloud.firestore`
export const repository = 'fhenriquefcruz/cfp-money'
export const workflow = '.github/workflows/deploy-firestore-rules.yml'
export const baselinePath = 'scripts/firestore-rules-baseline'
const prefix = `https://firebaserules.googleapis.com/v1/`
const bootstrap = '6e3d8c0bbaf3e71effb1d39c276e2834a5812516'

export function normalize(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Missing rules source')
  return source.replace(/\r\n/g, '\n').trim()
}

export const hash = (source) => createHash('sha256').update(normalize(source)).digest('hex')
export const validRuleset = (name) =>
  typeof name === 'string' && /^projects\/cfp-money\/rulesets\/[A-Za-z0-9_-]+$/.test(name)

export function validateBaseline(source, metadata) {
  const m = metadata
  if (
    m?.schemaVersion !== 1 ||
    m.projectId !== project ||
    m.release !== 'cloud.firestore' ||
    !/^[a-f0-9]{40}$/.test(m.sourceCommit || '') ||
    m.normalizedSha256 !== hash(source) ||
    typeof m.verification?.workflowRunId !== 'string' ||
    !/^[1-9][0-9]*$/.test(m.verification.workflowRunId) ||
    !Number.isSafeInteger(m.verification?.runAttempt) ||
    m.verification.runAttempt < 1 ||
    (!validRuleset(m.rulesetName) &&
      !(
        m.rulesetName === undefined &&
        m.sourceCommit === bootstrap &&
        m.verification.workflowRunId === '50148493934' &&
        m.verification.runAttempt === 1
      ))
  ) {
    throw new Error('Invalid approved baseline metadata or hash')
  }
  return { source: normalize(source), metadata: m }
}

export function loadBaseline() {
  return validateBaseline(
    readFileSync(`${baselinePath}.rules`, 'utf8'),
    JSON.parse(readFileSync(`${baselinePath}.json`, 'utf8')),
  )
}

export function gitRules(sha) {
  return execFileSync('git', ['show', `${sha}:firestore.rules`], { encoding: 'utf8' })
}

export async function github(path) {
  if (!process.env.GH_TOKEN) throw new Error('Missing GitHub read token')
  const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
    headers: {
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error(`GitHub evidence unavailable: HTTP ${response.status}`)
  return response.json()
}

export async function verifyEvidence(baseline, get = github, read = gitRules) {
  const m = baseline.metadata
  const { workflowRunId: id, runAttempt: attempt } = m.verification
  if (hash(read(m.sourceCommit)) !== m.normalizedSha256) throw new Error('Source commit mismatch')
  const run = await get(`actions/runs/${id}/attempts/${attempt}`)
  if (
    String(run.id) !== id ||
    run.run_attempt !== attempt ||
    run.head_sha !== m.sourceCommit ||
    run.head_branch !== 'main' ||
    run.path !== workflow ||
    run.status !== 'completed' ||
    run.conclusion !== 'success' ||
    (run.event !== 'workflow_dispatch' &&
      !(run.event === 'push' && m.sourceCommit === bootstrap && id === '50148493934'))
  ) {
    throw new Error('Untrusted verification run')
  }
  const jobs = await get(`actions/runs/${id}/attempts/${attempt}/jobs?per_page=100`)
  if (
    !jobs.jobs?.some(
      (job) =>
        job.name === 'verify' &&
        job.conclusion === 'success' &&
        job.steps?.some(
          (step) =>
            step.name === 'Verify deployed rules match source' && step.conclusion === 'success',
        ),
    )
  ) {
    throw new Error('Missing successful post-deployment verification')
  }
  console.log(
    `Approved baseline: ${m.sourceCommit} sha256=${m.normalizedSha256} run=${id}/${attempt}`,
  )
}

export function validatePromotion(baseSha, baseline) {
  if (!baseSha) return
  if (!/^[a-f0-9]{40}$/.test(baseSha)) throw new Error('Invalid PR base SHA')
  const paths = execFileSync('git', ['diff', '--name-only', '-z', baseSha, 'HEAD'], {
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean)
  const allowed = [`${baselinePath}.rules`, `${baselinePath}.json`]
  if (!paths.some((path) => allowed.includes(path))) return
  // The first maintenance PR introduces the baseline; later promotions are isolated.
  const prior = execFileSync('git', ['ls-tree', '--name-only', baseSha, allowed[1]], {
    encoding: 'utf8',
  }).trim()
  if (!prior) return
  if (
    paths.some((path) => !allowed.includes(path)) ||
    baseline.source !== normalize(readFileSync('firestore.rules', 'utf8'))
  ) {
    throw new Error('Baseline promotion must be isolated and match reviewed rules')
  }
}

export async function assertMain(get = github) {
  const sha = process.env.GITHUB_SHA
  if (
    process.env.GITHUB_REF !== 'refs/heads/main' ||
    !/^[a-f0-9]{40}$/.test(sha || '') ||
    (await get('branches/main')).commit?.sha !== sha ||
    execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !== sha ||
    hash(gitRules(sha)) !== hash(readFileSync('firestore.rules', 'utf8'))
  ) {
    throw new Error('Not the current reviewed main revision')
  }
}

export function classify(live, baseline, intended) {
  const m = baseline.metadata
  if (live.source === baseline.source) {
    if (m.rulesetName && live.name !== m.rulesetName) throw new Error('External ruleset change')
    return live.source === normalize(intended) ? 'current' : 'approved'
  }
  if (live.source === normalize(intended)) return 'pending-promotion'
  throw new Error('Live rules diverged from approved baseline and intended source')
}

export function rulesApi(token) {
  if (!token) throw new Error('Missing Firebase access token')
  return async (path, method = 'GET', body) => {
    const response = await fetch(prefix + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error(`Firebase Rules API ${method}: HTTP ${response.status}`)
    return response.json()
  }
}

export async function readLive(request) {
  const release = await request(releaseName)
  if (release.name !== releaseName || !validRuleset(release.rulesetName)) {
    throw new Error('Unexpected release or ruleset')
  }
  const ruleset = await request(release.rulesetName)
  const files = ruleset.source?.files
  if (
    ruleset.name !== release.rulesetName ||
    !Array.isArray(files) ||
    files.length !== 1 ||
    files[0].name !== 'firestore.rules'
  ) {
    throw new Error('Unexpected ruleset source')
  }
  return { name: release.rulesetName, source: normalize(files[0].content) }
}

export async function publish(request, baseline, intended, checkMain) {
  await checkMain()
  const previous = await readLive(request)
  const state = classify(previous, baseline, intended)
  console.log(`Live rules state: ${state}`)
  if (state !== 'approved') return state
  if (!baseline.metadata.rulesetName) {
    throw new Error('Bootstrap promotion required before publication')
  }
  const created = await request(`projects/${project}/rulesets`, 'POST', {
    source: { files: [{ name: 'firestore.rules', content: intended }] },
  })
  if (!validRuleset(created.name)) throw new Error('Unexpected created ruleset')
  await checkMain()
  const current = await readLive(request)
  if (current.name !== previous.name || current.source !== previous.source) {
    throw new Error('Live rules changed during publication')
  }
  await request(releaseName, 'PATCH', {
    release: { name: releaseName, rulesetName: created.name },
    updateMask: 'rulesetName',
  })
  const live = await readLive(request)
  if (live.name !== created.name || live.source !== normalize(intended)) {
    throw new Error('Post-publication mismatch')
  }
  return 'published'
}

export function candidate(live, intended, sha, id, attempt) {
  if (live.source !== normalize(intended)) throw new Error('Post-deployment mismatch')
  const metadata = {
    schemaVersion: 1,
    projectId: project,
    release: 'cloud.firestore',
    sourceCommit: sha,
    normalizedSha256: hash(intended),
    rulesetName: live.name,
    verification: { workflowRunId: id, runAttempt: attempt },
  }
  return validateBaseline(intended, metadata)
}
