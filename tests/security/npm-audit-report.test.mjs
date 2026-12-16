import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseNpmAuditResult, runNpmAudit } from '../../scripts/npm-audit-report.mjs'

const emptyReport = () => ({
  auditReportVersion: 2,
  vulnerabilities: {},
  metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 } },
})
const result = (report, status = 0) => ({ status, stdout: JSON.stringify(report) })
const finding = () => ({
  severity: 'high',
  range: '<1.0.1',
  via: [{ severity: 'high', range: '<1.0.1', url: 'https://example.invalid/advisory' }],
})
const reportWithFinding = () => ({
  ...emptyReport(),
  vulnerabilities: { 'example-package': finding() },
  metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 1, critical: 0, total: 1 } },
})

test('aceita relatório limpo e estruturalmente completo', () => {
  assert.deepEqual(parseNpmAuditResult(result(emptyReport())), emptyReport())
})

test('exit 1 com findings válidos continua disponível para a política bloquear', () => {
  const report = reportWithFinding()
  assert.deepEqual(parseNpmAuditResult(result(report, 1)), report)
})

test('exit 0 não oculta findings válidos, independentemente de audit-level', () => {
  const report = reportWithFinding()
  assert.deepEqual(parseNpmAuditResult(result(report)), report)
})

test('preserva findings transitivos com referências via string', () => {
  const report = reportWithFinding()
  report.vulnerabilities.parent = { severity: 'high', range: '*', via: ['example-package'] }
  report.metadata.vulnerabilities.high = 2
  report.metadata.vulnerabilities.total = 2
  assert.deepEqual(parseNpmAuditResult(result(report, 1)), report)
})

for (const [name, response] of [
  ['erro do registry com JSON', result({ error: { code: 'EAI_AGAIN' } }, 1)],
  ['erro com campos aparentando relatório limpo', result({ ...emptyReport(), error: {} })],
  ['objeto vazio', result({})],
  ['JSON null', result(null)],
  ['relatório antigo', result({ ...emptyReport(), auditReportVersion: 1 })],
  ['sem metadata', result({ auditReportVersion: 2, vulnerabilities: {} })],
  [
    'metadata incompleta',
    result({ ...emptyReport(), metadata: { vulnerabilities: { total: 0 } } }),
  ],
  ['vulnerabilities ausente', result({ ...emptyReport(), vulnerabilities: undefined })],
  ['vulnerabilities array', result({ ...emptyReport(), vulnerabilities: [] })],
  ['stdout vazio', { status: 1, stdout: '' }],
  ['JSON truncado', { status: 0, stdout: '{' }],
  ['processo interrompido', { status: null, signal: 'SIGTERM', stdout: '{}' }],
  ['erro ao executar npm', { status: null, error: new Error('ENOENT') }],
  ['exit inesperado', result(emptyReport(), 2)],
  ['exit 1 limpo', result(emptyReport(), 1)],
  [
    'contagens inconsistentes',
    result({ ...reportWithFinding(), metadata: emptyReport().metadata }),
  ],
  [
    'referência via inexistente',
    result({
      ...reportWithFinding(),
      vulnerabilities: { 'example-package': { ...finding(), via: ['missing-package'] } },
    }),
  ],
  [
    'finding malformado',
    result({
      ...reportWithFinding(),
      vulnerabilities: { 'example-package': { severity: 'high' } },
    }),
  ],
]) {
  test(`bloqueia ${name}`, () => {
    assert.throws(() => parseNpmAuditResult(response), /Auditoria npm inconclusiva/)
  })
}

test('executa npm audit de produção e completo sem ignorar erro de rede', () => {
  for (const omitDev of [true, false]) {
    const fakeSpawn = (_command, args, options) => {
      assert.equal(args.includes('--omit=dev'), omitDev)
      assert.ok(args.includes('audit'))
      assert.ok(args.includes('--json'))
      assert.equal(options.encoding, 'utf8')
      return result({ error: { code: 'EAI_AGAIN' } }, 1)
    }
    assert.throws(() => runNpmAudit(omitDev, fakeSpawn), /Auditoria npm inconclusiva/)
  }
})
