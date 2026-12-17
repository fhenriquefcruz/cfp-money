import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const distRoot = 'dist'

const indexPath = join(distRoot, 'index.html')

// Budget v2: recalibrado após a correção de segurança do DOMPurify e a
// introdução da semântica financeira auditável da Phase 42A. Na Phase 42D,
// o teto total ganhou 1 KiB de margem para absorver a auditoria de orçamentos.
// A Phase 41B acrescenta mais 1 KiB global para a personalização transparente,
// compensado por um teto dedicado da rota Money. Na Phase 45, o teto total ganha
// 4 KiB para a semântica auditável de Poupança/Reservas distribuída nas rotas
// lazy; o carregamento inicial e o maior chunk permanecem inalterados. Na
// Phase 46, a Central de Reservas adiciona um chunk lazy de 3,39 KiB gzip;
// o teto total recebe 5 KiB de margem dedicada, sem ampliar o bootstrap.
// Na Fase 52, o calendário acessível é carregado sob demanda.
// A medição das builds de 19/10/2026 registrou 242,31 KiB de JS inicial,
// 723,73 KiB de JS total e 20,50 KiB de CSS (gzip). Os limites incluem
// margem pequena e explícita para o seletor de datas visual, sem desativar
// o bloqueio de regressões de performance.
// Fase 56: a barra proporcional, ranking expansível e legenda acessível de
// categorias adicionam ~2,1 KiB JS gzip global e ~0,15 KiB CSS ao baseline.
// Novos limites: 727 KiB global e 21 KiB CSS; o teto de JS inicial de
// 242,5 KiB, da rota Money e do maior chunk permanecem inalterados.
// Fase 58: novo esquema responsivo e identidade por módulo acrescentam
// ~0,9 KiB gzip em CSS, medidos na build da PR #131 (21,87 KiB).
// Teto CSS limitado a 22,5 KiB. JS inicial e global permanecem intocados.
// Fase 58: medição final da CI registrou 727,18 KiB JS gzip total.
// A medição pós-correção do DOMPurify chegou a 727,52 KiB gzip; a
// margem total de 768 bytes cobre o ranking e essa atualização de segurança.
// limite de carregamento inicial, CSS, Money e chunks permanecem intactos.
// Fases 57-58 combinadas: anexos são carregados sob demanda; estimativa
// inicial conservadora de 245 KiB JS e teto total de 734 KiB gzip.
// Revalidar pelos números reais de CI antes de integrar.
// Fase 61.2: o fluxo de conciliação assistida adiciona um modal lazy,
// confirmação dupla e reversão de vínculos. A PR #148 mediu 738,79 KiB
// de JS total gzip, mantendo 244,08 KiB de JS inicial abaixo de 245 KiB.
// Reservamos 5 KiB exclusivamente no total global (739 KiB), sem ampliar
// os tetos de carregamento inicial, rota Money, maior chunk ou CSS.
// Fase 66.4: +2 KiB apenas no teto agregado (741 KiB) para a auditoria
// consultiva de cartões; os demais limites, tolerâncias e barreiras de segurança
// permanecem idênticos. Revisar métricas da CI no SHA final antes do merge.
// Apresentação pública e identidade azul: a tela é carregada sob demanda.
// A build local mediu 743,58 KiB de JS total e 23,02 KiB de CSS inicial;
// o JS inicial permaneceu abaixo de 245 KiB. Teto agregado: 744 KiB;
// CSS inicial: 23,5 KiB. A atualização de segurança do React Router mediu
// 245,06 KiB iniciais e 743,95 KiB totais; margem de 0,44/1,05 KiB.
// Primeiro vencimento explícito no formulário e no Money: a build mediu
// 745,23 KiB de JS total e 18,71 KiB na rota Money. A margem adicional de
// 0,5 KiB fica restrita a essas duas métricas; o carregamento inicial não muda.
// Diagramação contextual de Transações/Faturas: medidos 246,01 KiB de JS
// inicial, 746,47 KiB no total e 24,29 KiB de CSS. Os novos tetos acrescentam
// 1 KiB apenas ao JS inicial, 1,5 KiB ao total e 1 KiB ao CSS.
// Etapa 1.1 (Contas): a base mediu 746,22 KiB de JS total gzip, a 794 bytes
// do teto; o módulo novo, carregado sob demanda, acrescenta 4.368 bytes
// (750,49 KiB no total). O teto agregado sobe 4 KiB, para 751 KiB, sem
// ampliar JS inicial, rota Money, maior chunk ou CSS.
// Revisao etapa 1.2 (vinculos transacao-conta): contexto de Contas
// compartilhado entre rotas eleva o JS inicial para 254770 bytes e o
// total para 772198 bytes. Tetos sobem para 249 KiB (inicial) e
// 755 KiB (total), sem ampliar rota Money, maior chunk ou CSS.
const limits = {
  initialJavaScriptGzipBytes: 249 * 1024,
  totalJavaScriptGzipBytes: 755 * 1024,
  // O controle de preferências acessível acrescenta menos de 0,5 KiB à rota.
  moneyRouteGzipBytes: 19 * 1024,
  largestJavaScriptGzipBytes: 140 * 1024,
  initialCssGzipBytes: 24 * 1024 + 512,
}

// Fase 55: novas leituras do Dashboard e compromissos de cartões ocupam cerca de
// 0,1 KiB gzip adicional na medição da CI. Acrescentamos somente 256 bytes ao
// teto total, preservando os limites de carregamento inicial, CSS e Money.
// Builds idênticos podem variar alguns bytes no gzip entre jobs isolados.
// Mantemos o alvo nominal e toleramos somente ruído microscópico de medição.
const measurementToleranceBytes = {
  initialJavaScriptGzipBytes: 64,
}

if (!existsSync(indexPath)) {
  throw new Error('dist/index.html ausente. Execute npm run build antes da verificação.')
}

const indexHtml = readFileSync(indexPath, 'utf8')
const assets = []

function walk(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    const stat = statSync(path)

    if (stat.isDirectory()) {
      walk(path)
      continue
    }

    const content = readFileSync(path)

    assets.push({
      file: relative(distRoot, path).replaceAll('\\', '/'),
      extension: extname(path).toLowerCase(),
      bytes: content.length,
      gzipBytes: gzipSync(content).length,
    })
  }
}

walk(distRoot)

const normalizeReference = (reference) =>
  reference
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/^\/(?:cfp-money\/)?/, '')
    .replace(/^\.\//, '')
    .replace(/^\//, '')

const initialReferences = new Set(
  [...indexHtml.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map((match) =>
    normalizeReference(match[1]),
  ),
)

for (const asset of assets) {
  asset.initial = initialReferences.has(asset.file)
}

const sum = (items, field) => items.reduce((total, item) => total + item[field], 0)

const javascript = assets.filter((asset) => asset.extension === '.js')
const css = assets.filter((asset) => asset.extension === '.css')
const initialJavaScript = javascript.filter((asset) => asset.initial)
const initialCss = css.filter((asset) => asset.initial)
const largestJavaScript = [...javascript].sort(
  (first, second) => second.gzipBytes - first.gzipBytes,
)[0]
const moneyRoute = javascript.find((asset) => /^assets\/Money-.*\.js$/i.test(asset.file))

const metrics = {
  initialJavaScriptGzipBytes: sum(initialJavaScript, 'gzipBytes'),
  totalJavaScriptGzipBytes: sum(javascript, 'gzipBytes'),
  moneyRouteGzipBytes: moneyRoute?.gzipBytes || 0,
  largestJavaScriptGzipBytes: largestJavaScript?.gzipBytes || 0,
  initialCssGzipBytes: sum(initialCss, 'gzipBytes'),
}

const failures = []

if (!moneyRoute) {
  failures.push('O chunk dedicado do Money não foi encontrado no build.')
}

for (const [metric, limit] of Object.entries(limits)) {
  const tolerance = measurementToleranceBytes[metric] || 0
  const enforcedLimit = limit + tolerance

  if (metrics[metric] > enforcedLimit) {
    failures.push(
      `${metric}: ${metrics[metric]} bytes; limite nominal: ${limit} bytes; tolerância de medição: ${tolerance} bytes`,
    )
  }
}

const initialFiles = [...initialReferences]

if (initialFiles.some((file) => /charts-/i.test(file))) {
  failures.push('O chunk de gráficos continua referenciado no HTML inicial.')
}

if (initialFiles.some((file) => /jspdf|autotable|html2canvas|purify/i.test(file))) {
  failures.push('Bibliotecas de exportação PDF entraram no carregamento inicial.')
}

const report = {
  generatedAt: new Date().toISOString(),
  limits,
  measurementToleranceBytes,
  metrics,
  largestJavaScript,
  initialAssets: assets.filter((asset) => asset.initial),
  failures,
}

writeFileSync(join(distRoot, 'performance-budget.json'), `${JSON.stringify(report, null, 2)}\n`)

const kib = (bytes) => `${(bytes / 1024).toFixed(2)} KiB`

console.log('Orçamento de performance:')
console.table([
  {
    métrica: 'JavaScript inicial gzip',
    atual: kib(metrics.initialJavaScriptGzipBytes),
    limite: kib(limits.initialJavaScriptGzipBytes),
  },
  {
    métrica: 'JavaScript total gzip',
    atual: kib(metrics.totalJavaScriptGzipBytes),
    limite: kib(limits.totalJavaScriptGzipBytes),
  },
  {
    métrica: 'Rota Money gzip',
    atual: kib(metrics.moneyRouteGzipBytes),
    limite: kib(limits.moneyRouteGzipBytes),
  },
  {
    métrica: 'Maior JavaScript gzip',
    atual: kib(metrics.largestJavaScriptGzipBytes),
    limite: kib(limits.largestJavaScriptGzipBytes),
  },
  {
    métrica: 'CSS inicial gzip',
    atual: kib(metrics.initialCssGzipBytes),
    limite: kib(limits.initialCssGzipBytes),
  },
])

console.log('Assets iniciais:')
console.table(
  report.initialAssets.map((asset) => ({
    arquivo: asset.file,
    gzip: kib(asset.gzipBytes),
  })),
)

if (failures.length > 0) {
  console.error('Orçamento de performance excedido:')
  failures.forEach((failure) => console.error(`- ${failure}`))
  process.exitCode = 1
} else {
  console.log('Orçamento de performance validado com sucesso.')
}
