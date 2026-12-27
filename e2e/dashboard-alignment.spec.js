import { expect, test } from '@playwright/test'
import { prepareE2EPage } from './support'

// Cartões desencaixados já voltaram mais de uma vez: a medida trava o alinhamento.
for (const width of [320, 390, 820, 1024, 1280, 1440, 1920]) {
  test(`cartões do Início ficam alinhados em ${width}px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-390', 'A largura é definida pelo próprio teste.')
    await page.setViewportSize({ width, height: 900 })
    await prepareE2EPage(page, '/dashboard')
    await expect(page.getByRole('heading', { name: 'Quem lidera os gastos' })).toBeVisible()

    // A entrada animada desloca os cartões; mede quando ela termina.
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.dashboard-premium [style*="opacity"]')].every(
        (item) => getComputedStyle(item).opacity === '1' && !/translate/.test(item.style.transform),
      ),
    )
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.dashboard-premium .aurora-card, .dashboard-premium__toolbar')]
        .filter((card) => !card.parentElement.closest('.aurora-card'))
        .map((card) => {
          const { left, right, top, bottom } = card.getBoundingClientRect()
          return { left, right, top, bottom, radius: getComputedStyle(card).borderRadius }
        }),
    )
    const rows = []
    for (const box of boxes) {
      const row = rows.find(([first]) => Math.abs(first.top - box.top) <= 1)
      if (row) row.push(box)
      else rows.push([box])
    }
    const [{ left, right }] = boxes
    const splits = new Set()

    for (const row of rows) {
      expect(Math.abs(row[0].left - left)).toBeLessThanOrEqual(1)
      expect(Math.abs(row.at(-1).right - right)).toBeLessThanOrEqual(1)
      for (const box of row) expect(Math.abs(box.bottom - row[0].bottom)).toBeLessThanOrEqual(1)
      if (row.length > 1) splits.add(Math.round(row[0].right))
    }
    expect(rows.length).toBeGreaterThan(4)
    expect(splits.size).toBeLessThanOrEqual(1)
    expect(new Set(boxes.map((box) => box.radius)).size).toBe(1)
  })
}
