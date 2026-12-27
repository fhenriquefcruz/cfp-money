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
  'money',
  'categories',
  'profile',
]

const visibleTexts = () => {
  const found = []
  for (const element of document.querySelectorAll('body *')) {
    const node = [...element.childNodes].find((n) => n.nodeType === 3 && n.data.trim())
    if (!node || element.closest('[disabled],[aria-disabled="true"],script,style,option,svg'))
      continue
    const range = document.createRange()
    range.selectNode(node)
    const box = range.getBoundingClientRect()
    if (box.width < 4 || box.top < 2 || box.bottom > innerHeight - 2) continue
    if (box.left < 0 || box.right > innerWidth) continue
    const covered = [0.02, 0.5, 0.98].some((x) =>
      [0.1, 0.9].some((y) => {
        const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)
        return !hit || !(hit === element || element.contains(hit) || hit.contains(element))
      }),
    )
    if (covered) continue
    const style = getComputedStyle(element)
    const size = Number.parseFloat(style.fontSize)
    found.push({
      text: element.textContent.trim().slice(0, 40),
      box: [box.left, box.top, box.width, box.height],
      color: style.color,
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
  const luminance = (data, at = 0) => {
    const [r, g, b] = [0, 1, 2].map((i) => {
      const value = data[at + i] / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  return texts
    .map(({ text, box, color, minimum }) => {
      swatch.clearRect(0, 0, 1, 1)
      swatch.fillStyle = color
      swatch.fillRect(0, 0, 1, 1)
      const ink = luminance(swatch.getImageData(0, 0, 1, 1).data)
      const [x, y, width, height] = box.map(Math.round)
      const { data } = screen.getImageData(
        x + 1,
        Math.round(y + height * 0.25),
        Math.max(1, width - 2),
        Math.max(1, Math.round(height / 2)),
      )
      const ratios = []
      for (let at = 0; at < data.length; at += 16) {
        const back = luminance(data, at)
        ratios.push((Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05))
      }
      ratios.sort((a, b) => a - b)
      return { text, minimum, ratio: ratios[Math.floor(ratios.length * 0.03)] }
    })
    .filter(({ ratio, minimum }) => ratio < minimum)
    .map(({ text, ratio, minimum }) => `${text}: ${ratio.toFixed(2)} (mínimo ${minimum})`)
}

for (const theme of ['light', 'dark']) {
  for (const route of routes) {
    test(`texto legível sobre o fundo real: ${route}, tema ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await prepareE2EPage(page, `/${route}`)
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
      await page.waitForTimeout(700)
      const failures = new Set()
      let measured = 0
      for (const top of [0, 600, 1300]) {
        await page.evaluate((y) => {
          for (const area of [document.scrollingElement, document.querySelector('main')])
            area?.scrollTo({ top: y, behavior: 'instant' })
        }, top)
        await page.waitForTimeout(200)
        const texts = await page.evaluate(visibleTexts)
        const hidden = await page.addStyleTag({
          content:
            '*{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}svg{opacity:0!important}',
        })
        const png = (await page.screenshot({ scale: 'css' })).toString('base64')
        for (const failure of await page.evaluate(measure, { png, texts })) failures.add(failure)
        await hidden.evaluate((node) => node.remove())
        measured += texts.length
      }
      expect(measured).toBeGreaterThan(5)
      expect([...failures]).toEqual([])
    })
  }
}
