import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

const errors = []

const fail = (message) => {
  errors.push(message)
  console.error(`Auditoria: ${message}`)
}

const packageJson = JSON.parse(readFileSync('package.json', 'utf8'))

if (packageJson.dependencies?.['react-router-dom'] !== '7.18.5') {
  fail('react-router-dom deve permanecer fixado na versão corrigida 7.18.5.')
}

if (packageJson.dependencies?.firebase !== '10.14.1') {
  fail('firebase deve permanecer fixado em 10.14.1.')
}

if (packageJson.overrides?.undici !== '6.29.1') {
  fail('undici deve permanecer na versão corrigida 6.29.1.')
}
if (packageJson.overrides?.zod !== '4.6.7') {
  fail('zod deve permanecer na versão corrigida 4.6.7.')
}
if (packageJson.overrides?.['cross-spawn'] !== '7.1.0') {
  fail('cross-spawn deve permanecer na versão corrigida 7.1.0.')
}
const lockedPackages = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages ?? {}
for (const [path, version] of Object.entries({
  'node_modules/body-parser': '1.20.9',
  'node_modules/@modelcontextprotocol/sdk/node_modules/body-parser': '2.4.0',
})) {
  if (lockedPackages[path]?.version !== version) {
    fail(`body-parser inseguro ou ausente no lockfile: ${path}.`)
  }
}

const deployWorkflow = readFileSync('.github/workflows/deploy.yml', 'utf8')
const readme = readFileSync('README.md', 'utf8')
const operationsRunbook = readFileSync('docs/OPERATIONS_RUNBOOK.md', 'utf8')

const requiredDeploySettings = [
  "VITE_BACKEND_MODE: 'disabled'",
  "VITE_EMAIL_NOTIFICATIONS_ENABLED: 'true'",
  "VITE_APP_CHECK_ENABLED: 'true'",
  "VITE_REQUIRE_APP_CHECK: 'true'",
  "VITE_APP_CHECK_DEBUG: 'false'",
  "VITE_ENFORCE_LEGAL_GATE: 'true'",
]

for (const setting of requiredDeploySettings) {
  if (!deployWorkflow.includes(setting)) {
    fail(`configuração de produção ausente ou divergente em deploy.yml: ${setting}`)
  }
}

for (const [documentName, contents] of [
  ['README', readme],
  ['OPERATIONS_RUNBOOK', operationsRunbook],
]) {
  if (contents.includes('VITE_ENFORCE_LEGAL_GATE=false')) {
    fail(
      `${documentName} não pode recomendar VITE_ENFORCE_LEGAL_GATE=false para o modo Spark atual.`,
    )
  }
}

const privacyGatewaySource = readFileSync('src/services/privacyGateway.js', 'utf8')
const sparkPrivacySource = readFileSync('src/services/sparkPrivacy.js', 'utf8')

if (
  !privacyGatewaySource.includes('recordSparkLegalAcceptance') ||
  !sparkPrivacySource.includes('export async function recordSparkLegalAcceptance')
) {
  fail('o legal gate em modo Spark exige fallback de persistência jurídica no Firestore.')
}

const appSource = readFileSync('src/App.jsx', 'utf8')

if (!appSource.includes('HashRouter') || !appSource.includes('react-router-dom')) {
  fail('A aplicação deve permanecer em modo declarativo com HashRouter.')
}

const forbiddenMarkers = [
  'RouterProvider',
  'createBrowserRouter',
  'createHashRouter',
  'createMemoryRouter',
  'createStaticRouter',
  'createRequestHandler',
  'unstable_matchRSC',
  'unstable_RSC',
  'react-server-dom',
  '@react-router/dev',
  '@react-router/node',
  '@react-router/cloudflare',
]

const sourceExtensions = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx'])

const sourceFiles = []

const walk = (directory) => {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    const stat = statSync(path)

    if (stat.isDirectory()) {
      walk(path)
      continue
    }

    if (sourceExtensions.has(extname(path))) {
      sourceFiles.push(path)
    }
  }
}

walk('src')

for (const path of sourceFiles) {
  const contents = readFileSync(path, 'utf8')

  for (const marker of forbiddenMarkers) {
    if (contents.includes(marker)) {
      fail(`API incompatível com a exceção RSC encontrada em ${path}: ${marker}`)
    }
  }
}

for (const dependencyName of Object.keys({
  ...(packageJson.dependencies ?? {}),
  ...(packageJson.devDependencies ?? {}),
})) {
  if (
    dependencyName.startsWith('@react-router/') ||
    dependencyName.startsWith('react-server-dom-')
  ) {
    fail(`dependência incompatível com a exceção RSC: ${dependencyName}`)
  }
}

const runAudit = (omitDev) => {
  const argumentsList = ['audit', '--json']

  if (omitDev) {
    argumentsList.splice(1, 0, '--omit=dev')
  }

  const npmCli = process.env.npm_execpath
  const command = npmCli ? process.execPath : 'npm'
  const commandArgs = npmCli ? [npmCli, ...argumentsList] : argumentsList

  try {
    return JSON.parse(
      execFileSync(command, commandArgs, {
        encoding: 'utf8',
        maxBuffer: 30 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    )
  } catch (error) {
    const output = String(error.stdout ?? '').trim()

    if (!output) {
      throw error
    }

    return JSON.parse(output)
  }
}

const productionAudit = runAudit(true)

const productionVulnerabilities = productionAudit.vulnerabilities ?? {}

for (const [packageName, entry] of Object.entries(productionVulnerabilities)) {
  fail(
    `${packageName}: vulnerabilidade de produção encontrada; severidade ${entry.severity}; faixa ${entry.range}.`,
  )
}

const fullAudit = runAudit(false)

const fullVulnerabilities = fullAudit.vulnerabilities ?? {}

// Exceção temporária e estreita para um advisory sem release corrigida em braces.
// O npm propaga a mesma vulnerabilidade por várias ferramentas de build (Tailwind,
// gh-pages, firebase-tools etc.). A exceção só vale para dependências dev-only e
// somente quando toda folha high/critical do encadeamento for exatamente o
// advisory conhecido de braces.
const toleratedDevOnlyAdvisories = new Map([
  [
    'https://github.com/advisories/ghsa-vfj7-8cjw-p6xm',
    { packageName: 'braces', range: '<=3.0.3' },
  ],
])

const collectHighSeverityLeaves = (packageName, seen = new Set()) => {
  if (seen.has(packageName)) return []
  seen.add(packageName)

  const entry = fullVulnerabilities[packageName]
  if (!entry) return []

  return (entry.via ?? []).flatMap((via) => {
    if (typeof via === 'string') {
      const linked = fullVulnerabilities[via]
      if (!linked || (linked.severity !== 'high' && linked.severity !== 'critical')) {
        return []
      }
      return collectHighSeverityLeaves(via, new Set(seen))
    }

    if (!via?.url || (via.severity !== 'high' && via.severity !== 'critical')) {
      return []
    }

    return [
      {
        url: String(via.url).toLowerCase(),
        packageName: via.name || via.dependency || packageName,
        range: via.range || '',
      },
    ]
  })
}

const isToleratedDevLeaf = (leaf) => {
  const expected = toleratedDevOnlyAdvisories.get(leaf.url)
  return expected && leaf.packageName === expected.packageName && leaf.range === expected.range
}

for (const [packageName, entry] of Object.entries(fullVulnerabilities)) {
  if (entry.severity !== 'high' && entry.severity !== 'critical') continue

  const highLeaves = collectHighSeverityLeaves(packageName)
  const isDevOnly = !productionVulnerabilities[packageName]
  const isOnlyToleratedAdvisory = highLeaves.length > 0 && highLeaves.every(isToleratedDevLeaf)

  if (isDevOnly && isOnlyToleratedAdvisory) {
    const urls = [...new Set(highLeaves.map((leaf) => leaf.url))]
    console.warn(`Auditoria: exceção dev-only temporária para ${packageName} (${urls.join(', ')}).`)
    continue
  }

  fail(`${packageName}: vulnerabilidade ${entry.severity} encontrada.`)
}

if (errors.length > 0) {
  process.exit(1)
}

console.log('Auditoria: nenhuma vulnerabilidade de produção encontrada.')

const summary = fullAudit.metadata?.vulnerabilities ?? {}

console.log(
  [
    'Auditoria completa:',
    `low=${summary.low ?? 0},`,
    `moderate=${summary.moderate ?? 0},`,
    `high=${summary.high ?? 0},`,
    `critical=${summary.critical ?? 0}.`,
  ].join(' '),
)

console.log('Auditoria: nenhuma vulnerabilidade alta ou crítica encontrada.')
