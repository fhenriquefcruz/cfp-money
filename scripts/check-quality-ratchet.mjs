// Trava de qualidade: estes números só podem diminuir.
// `--update` grava os valores atuais e é aceito apenas quando nenhum piorou.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import postcss from 'postcss'

const LIMITS_FILE = 'scripts/quality-ratchet.json'
const LABELS = {
  cssLines: 'linhas de CSS',
  cssImportant: 'usos de !important',
  unusedCssClasses: 'classes CSS sem uso',
  hexColorsInScreens: 'cores fixas nos componentes',
  linesInLargeFiles: 'linhas acima de 600 por componente',
  unusedComponents: 'componentes sem uso',
}

const walk = async (directory) =>
  (
    await Promise.all(
      (await readdir(directory, { withFileTypes: true })).map((entry) =>
        entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)],
      ),
    )
  ).flat()

const lineCount = (text) => text.trimEnd().split('\n').length
const matches = (text, pattern) => (text.match(pattern) || []).length

const files = await Promise.all(
  (await walk('src')).map(async (path) => ({
    path: path.replaceAll('\\', '/'),
    text: /\.(css|jsx?|html)$/.test(path) ? await readFile(path, 'utf8') : '',
  })),
)
const styles = files.filter(({ path }) => path.endsWith('.css'))
const code = files.filter(({ path }) => /\.jsx?$/.test(path) && !/\.test\.jsx?$/.test(path))
const components = code.filter(({ path }) => /^src\/components\/.*\.jsx$/.test(path))
const markup = `${code.map(({ text }) => text).join('\n')}\n${await readFile('index.html', 'utf8')}`

// Classes montadas com `${}` contam como usadas pelo prefixo; as da Recharts vêm da biblioteca.
const prefixes = [...markup.matchAll(/([a-z][\w-]*(?:--|__|-))\$\{/g)].map(([, prefix]) => prefix)
const names = new Set(markup.match(/[\w-]+/g))
const isUsed = (name) =>
  names.has(name) ||
  name.startsWith('recharts') ||
  prefixes.some((prefix) => name.startsWith(prefix))
const unusedClasses = new Set()
for (const { text } of styles) {
  postcss.parse(text).walkRules((rule) => {
    for (const [, name] of rule.selector.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
      if (!isUsed(name)) unusedClasses.add(name)
    }
  })
}

const unusedComponents = components.filter(({ path }) => {
  const name = path.split('/').at(-1).replace('.jsx', '')
  return !code.some((other) => other.path !== path && other.text.includes(`/${name}'`))
})

const current = {
  cssLines: styles.reduce((total, { text }) => total + lineCount(text), 0),
  cssImportant: styles.reduce((total, { text }) => total + matches(text, /!important/g), 0),
  unusedCssClasses: unusedClasses.size,
  hexColorsInScreens: components.reduce(
    (total, { text }) => total + matches(text, /#[\da-f]{6}\b/gi),
    0,
  ),
  linesInLargeFiles: components.reduce(
    (total, { text }) => total + Math.max(0, lineCount(text) - 600),
    0,
  ),
  unusedComponents: unusedComponents.length,
}

const limits = JSON.parse(await readFile(LIMITS_FILE, 'utf8').catch(() => '{}'))
const worse = Object.keys(current).filter((key) => current[key] > (limits[key] ?? Infinity))
const better = Object.keys(current).filter((key) => current[key] < (limits[key] ?? Infinity))

console.table(
  Object.fromEntries(
    Object.keys(current).map((key) => [
      LABELS[key],
      { limite: limits[key] ?? '-', atual: current[key] },
    ]),
  ),
)
if (unusedClasses.size) console.log('Classes sem uso:', [...unusedClasses].join(', '))
if (unusedComponents.length) {
  console.log('Componentes sem uso:', unusedComponents.map(({ path }) => path).join(', '))
}

if (worse.length) {
  console.error(`Trava de qualidade: piorou em ${worse.map((key) => LABELS[key]).join(', ')}.`)
  process.exit(1)
}
if (process.argv.includes('--update')) {
  await writeFile(LIMITS_FILE, `${JSON.stringify(current, null, 2)}\n`)
  console.log('Novos limites gravados.')
} else if (better.length) {
  console.log('Melhorou. Grave o novo limite: npm run check:quality -- --update')
} else {
  console.log('Trava de qualidade validada com sucesso.')
}
