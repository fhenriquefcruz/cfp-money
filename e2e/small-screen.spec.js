import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

for (const width of [320, 390]) {
  test(`textos essenciais inteiros em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })

    await prepareE2EPage(page, '/reports')
    const fits = (locator) =>
      locator.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)
    const month = page.getByRole('button', { name: /^Último mês do relatório/ })
    await expect(month).toBeVisible()
    expect(await fits(month.locator('span'))).toBe(true)

    // O painel de filtros ocupa toda a largura do cabeçalho.
    const unused = await page.locator('.reports-premium__filters').evaluate((panel) => {
      const header = panel.parentElement
      const style = getComputedStyle(header)
      return (
        header.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        panel.offsetWidth
      )
    })
    expect(Math.abs(unused)).toBeLessThanOrEqual(1)

    // Rótulo do eixo quebrado em duas linhas fica cortado no topo do gráfico.
    const labels = page.locator('.recharts-yAxis text')
    await expect(labels.first()).toBeAttached()
    const lines = await labels.evaluateAll((items) =>
      items.map((item) => item.querySelectorAll('tspan').length),
    )
    expect(new Set(lines)).toEqual(new Set([1]))

    const gaps = await page.locator('.aurora-bottom-nav').evaluate((nav) => {
      const boxes = [...nav.children].map((item) => {
        const range = document.createRange()
        range.selectNodeContents(item.querySelector('span'))
        return range.getBoundingClientRect()
      })
      return boxes.slice(1).map((box, index) => box.left - boxes[index].right)
    })
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4)

    await prepareE2EPage(page, '/transactions')
    const title = page.getByText(/^[A-ZÇ][a-zç]+ de 20\d{2}$/).first()
    await expect(title).toBeVisible()
    expect(await fits(title)).toBe(true)
  })
}
