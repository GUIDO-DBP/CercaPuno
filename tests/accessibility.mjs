import './output.mjs'
import { chromium } from 'playwright'
import fs from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' })
const output = []
try {
  for (const path of ['/', '/explorar', '/producto/1', '/negocios', '/cuenta', '/comercios']) {
    await page.goto('http://127.0.0.1:' + Number(process.env.PORT || 4180) + path, {
      waitUntil: 'domcontentloaded',
    })
    await page.locator('main').waitFor()
    await page.waitForTimeout(700)

    const result = await page.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
      return {
        version: r.testEngine.version,
        passes: r.passes.length,
        manual: r.incomplete.map((v) => v.id),
        violations: r.violations.map((v) => ({
          id: v.id,
          total: v.nodes.length,
          element: v.nodes[0].target,
          reason: v.nodes[0].failureSummary,
        })),
      }
    })
    console.log(path, result.violations)
    output.push({ path, ...result })
  }
  fs.writeFileSync('.runtime/results/axe.json', JSON.stringify(output, null, 2))
} finally {
  await browser.close()
}
