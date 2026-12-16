import { spawnSync } from 'node:child_process'

const levels = ['info', 'low', 'moderate', 'high', 'critical']
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function invalid(reason) {
  // Não imprimir stdout/stderr do npm: podem conter dados de registry ou credenciais.
  throw new Error(`Auditoria npm inconclusiva: ${reason}. Nenhuma aprovação emitida.`)
}

export function parseNpmAuditResult(result) {
  if (result.error || result.signal || ![0, 1].includes(result.status)) {
    invalid('processo não concluído normalmente')
  }

  let report
  try {
    report = JSON.parse(result.stdout)
  } catch {
    invalid('JSON ausente ou inválido')
  }

  if (
    !isRecord(report) ||
    'error' in report ||
    report.auditReportVersion !== 2 ||
    !isRecord(report.vulnerabilities) ||
    !isRecord(report.metadata?.vulnerabilities)
  ) {
    invalid('estrutura de relatório inesperada')
  }

  const summary = report.metadata.vulnerabilities
  const actual = Object.fromEntries(levels.map((level) => [level, 0]))
  for (const entry of Object.values(report.vulnerabilities)) {
    if (
      !isRecord(entry) ||
      !levels.includes(entry.severity) ||
      typeof entry.range !== 'string' ||
      !entry.range ||
      !Array.isArray(entry.via) ||
      !entry.via.length ||
      entry.via.some(
        (via) =>
          !(typeof via === 'string' && Object.hasOwn(report.vulnerabilities, via)) &&
          !(
            isRecord(via) &&
            levels.includes(via.severity) &&
            typeof via.url === 'string' &&
            via.url.length > 0 &&
            typeof via.range === 'string' &&
            via.range.length > 0
          ),
      )
    ) {
      invalid('entrada de vulnerabilidade incompleta')
    }
    actual[entry.severity] += 1
  }

  const total = Object.values(actual).reduce((sum, count) => sum + count, 0)
  if (levels.some((level) => summary[level] !== actual[level]) || summary.total !== total) {
    invalid('contagem de vulnerabilidades inconsistente')
  }
  if (result.status === 1 && total === 0) {
    invalid('processo falhou sem apresentar vulnerabilidades')
  }

  return report
}

export function runNpmAudit(omitDev, spawn = spawnSync) {
  const args = omitDev ? ['audit', '--omit=dev', '--json'] : ['audit', '--json']
  const npmCli = process.env.npm_execpath
  const command = npmCli ? process.execPath : 'npm'
  const commandArgs = npmCli ? [npmCli, ...args] : args

  return parseNpmAuditResult(
    spawn(command, commandArgs, {
      encoding: 'utf8',
      maxBuffer: 30 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  )
}
