import { expect, test } from '@playwright/test'
import { prepareE2EPage } from '../support'

// O axe não decide contraste sobre gradiente ou vidro. Aqui a cor do texto é comparada com os
// pixels que aparecem de fato atrás dele.
const routes = [
  'dashboard',
  'transactions',
  'transactions?view=cards',
  'savings',
  'budgets',
  'goals',
  'reports',
  'investments',
  'accounts',
  'categories',
  'profile',
]

const visibleTexts = () => {
  const found = []
  const fields = 'input:not([type="checkbox"],[type="radio"],[type="file"],[type="range"]),textarea'
  for (const element of document.querySelectorAll('body *')) {
    const isField = element.matches(fields)
    const node = [...element.childNodes].find((n) => n.nodeType === 3 && n.data.trim())
    if (!node && !isField) continue
    if (element.closest('[disabled],[aria-disabled="true"],script,style,option')) continue
    let style = getComputedStyle(element)
    // Escondido de verdade, inclusive para o leitor de tela. Transparência não conta como escondido.
    if (style.visibility !== 'visible') continue
    let box = element.getBoundingClientRect()
    if (isField) {
      const start = box.left + Number.parseFloat(style.paddingLeft)
      box = new DOMRect(start, box.top, 48, box.height)
      if (!element.value) style = getComputedStyle(element, '::placeholder')
    } else {
      const range = document.createRange()
      range.selectNode(node)
      box = range.getBoundingClientRect()
    }
    if (box.width < 4 || box.top < 2 || box.bottom > innerHeight - 2) continue
    if (box.left < 0 || box.right > innerWidth) continue
    const covered = [0.02, 0.5, 0.98].some((x) =>
      [0.1, 0.9].some((y) => {
        const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)
        return !hit || !(hit === element || element.contains(hit) || hit.contains(element))
      }),
    )
    if (covered) continue
    let opacity = 1
    for (let parent = element; parent; parent = parent.parentElement)
      opacity *= Number(getComputedStyle(parent).opacity)
    const size = Number.parseFloat(style.fontSize)
    found.push({
      text: (element.textContent || element.value || element.placeholder).trim().slice(0, 40),
      box: [box.left, box.top, box.width, box.height],
      color: element.closest('svg') ? style.fill : style.color,
      opacity,
      minimum: size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.5,
    })
  }
  return found
}

const measure = async ({ png, texts }) => {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  await image.decode()
  const context = (width, height) =>
    Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', {
      willReadFrequently: true,
    })
  const screen = context(image.width, image.height)
  screen.drawImage(image, 0, 0)
  const swatch = context(1, 1)
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((channel) => {
      const value = channel / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  return texts
    .map(({ text, box, color, opacity, minimum }) => {
      swatch.clearRect(0, 0, 1, 1)
      swatch.fillStyle = color
      swatch.fillRect(0, 0, 1, 1)
      const [red, green, blue, alpha] = swatch.getImageData(0, 0, 1, 1).data
      const strength = (alpha / 255) * opacity
      const [x, y, width, height] = box.map(Math.round)
      const { data } = screen.getImageData(
        x + 1,
        Math.round(y + height * 0.25),
        Math.max(1, width - 2),
        Math.max(1, Math.round(height / 2)),
      )
      const ratios = []
      for (let at = 0; at < data.length; at += 16) {
        const pixel = [data[at], data[at + 1], data[at + 2]]
        const back = luminance(pixel)
        const ink = luminance(
          [red, green, blue].map((channel, i) => channel * strength + pixel[i] * (1 - strength)),
        )
        ratios.push((Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05))
      }
      ratios.sort((a, b) => a - b)
      return { text, minimum, ratio: ratios[Math.floor(ratios.length * 0.03)] }
    })
    .filter(({ ratio, minimum }) => ratio < minimum)
    .map(({ text, ratio, minimum }) => `${text}: ${ratio.toFixed(2)} (mínimo ${minimum})`)
}

const HIDE_TEXT =
  '*{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}*::placeholder{color:transparent!important}svg{opacity:0!important}'

const openWithTheme = async (page, route, theme) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await prepareE2EPage(page, `/${route}`)
  await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
  // Espera as animações de entrada: duas leituras seguidas iguais.
  let previous = ''
  await expect(async () => {
    const current = JSON.stringify(await page.evaluate(visibleTexts))
    const settled = current === previous && current !== '[]'
    previous = current
    expect(settled).toBe(true)
  }).toPass({ intervals: [300], timeout: 10_000 })
}

const scrollTo = async (page, top) => {
  await page.evaluate((y) => {
    for (const area of [document.scrollingElement, document.querySelector('main')])
      area?.scrollTo({ top: y, behavior: 'instant' })
  }, top)
  await page.waitForTimeout(100)
}

// Parado, o Safari às vezes não redesenha as camadas depois que o texto é escondido, e toda foto
// sai com o texto ainda visível. Tirar e devolver o conteúdo obriga a página a se redesenhar.
const repaint = (page) =>
  page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    document.body.style.display = 'none'
    await frame()
    document.body.style.display = ''
    await frame()
  })

// As cores são lidas todas antes de esconder o texto: no Safari, a cor volta com atraso depois
// que o estilo é retirado, e uma leitura cedo demais sairia transparente.
const contrastFailures = async (page, positions) => {
  const reads = []
  for (const top of positions) {
    await scrollTo(page, top)
    reads.push(await page.evaluate(visibleTexts))
  }
  await page.addStyleTag({ content: HIDE_TEXT })
  await repaint(page)
  const failures = new Set()
  for (const [index, top] of positions.entries()) {
    await scrollTo(page, top)
    // O Safari pode repintar uma camada depois da foto, com o texto ainda visível (razão perto
    // de 1). Contraste ruim de verdade continua ruim em todas as tentativas.
    let found = []
    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (attempt) {
        await repaint(page)
        await scrollTo(page, top)
        await page.waitForTimeout(attempt * 150)
      }
      const png = (await page.screenshot({ scale: 'css' })).toString('base64')
      const current = await page.evaluate(measure, { png, texts: reads[index] })
      found = attempt ? found.filter((failure) => current.includes(failure)) : current
      if (!found.length) break
    }
    for (const failure of found) failures.add(failure)
  }
  return { failures: [...failures], measured: reads.flat().length }
}

// Falha de contraste de verdade se repete; oscilação da foto, não.
test.describe.configure({ retries: 1 })

for (const theme of ['light', 'dark']) {
  for (const route of routes) {
    test(`texto legível sobre o fundo real: ${route}, tema ${theme}`, async ({ page }) => {
      await openWithTheme(page, route, theme)
      const { failures, measured } = await contrastFailures(page, [0, 600, 1300])
      expect(measured).toBeGreaterThan(5)
      expect(failures).toEqual([])
    })
  }

  test(`barra inferior legível durante toda a rolagem, tema ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await openWithTheme(page, 'dashboard', theme)
    const positions = Array.from({ length: 30 }, (_, index) => index * 60)
    const { failures, measured } = await contrastFailures(page, positions)
    expect(measured).toBeGreaterThan(150)
    expect(failures).toEqual([])
  })

  test(`menos transparência deixa a barra sólida, tema ${theme}`, async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' })
    await openWithTheme(page, 'dashboard', theme)
    const bar = page.locator('.glass-bar:visible').first()
    const background = await bar.evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(background).toMatch(/^rgb\(/)
  })
}

test('o medidor reprova texto apagado por cor, alfa ou opacidade', async ({ page }) => {
  await openWithTheme(page, 'transactions', 'light')
  await page.evaluate(() => {
    const samples = [
      ['fraco pela cor', 'color:#c8d0dc'],
      ['fraco pelo alfa', 'color:rgb(0 0 0 / 30%)'],
      ['fraco pela opacidade', 'color:#000;opacity:.3'],
      ['texto bom', 'color:#000'],
    ]
    document
      .querySelector('main')
      .insertAdjacentHTML(
        'afterbegin',
        samples.map(([text, css]) => `<p style="background:#fff;${css}">${text}</p>`).join(''),
      )
  })
  const { failures } = await contrastFailures(page, [0])
  expect(failures.map((failure) => failure.split(':')[0]).sort()).toEqual([
    'fraco pela cor',
    'fraco pela opacidade',
    'fraco pelo alfa',
  ])
})
