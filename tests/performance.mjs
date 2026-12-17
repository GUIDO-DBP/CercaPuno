import './output.mjs'
import { chromium } from 'playwright'
import fs from 'node:fs'
const name = process.argv[2] || 'inicio'
if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('Etiqueta de prueba inválida')
const b = await chromium.launch({ channel: 'chrome' })
const results = []
try {
  for (const width of [1440, 390]) {
    for (let n = 0; n < 3; n++) {
      const p = await b.newPage({
        viewport: { width, height: width > 700 ? 960 : 844 },
        serviceWorkers: 'block',
      })
      const c = await p.context().newCDPSession(p)
      await c.send('Network.enable')
      await c.send('Network.setCacheDisabled', { cacheDisabled: true })
      await c.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 40,
        downloadThroughput: 1250000,
        uploadThroughput: 500000,
      })
      await c.send('Emulation.setCPUThrottlingRate', { rate: 2 })
      let errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      await p.addInitScript(() => {
        window.samples = { cls: 0, lcp: 0, gaps: [] }
        for (const type of ['largest-contentful-paint', 'layout-shift']) {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (type === 'layout-shift') {
                if (!e.hadRecentInput) window.samples.cls += e.value
              } else window.samples.lcp = e.startTime
            }
          }).observe({ type, buffered: true })
        }
        let prev
        const tick = (t) => {
          if (prev) window.samples.gaps.push(t - prev)
          prev = t
          if (t < 2200) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      await p.goto('http://127.0.0.1:' + Number(process.env.PORT || 4180) + '/')
      await p.locator('.card').first().waitFor()
      await p.waitForTimeout(2800)
      const m = await p.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0]
        const r = performance.getEntriesByType('resource')
        const { cls, lcp, gaps } = window.samples
        return {
          load: Math.round(nav.loadEventEnd),
          lcp: Math.round(lcp),
          cls: +cls.toFixed(4),
          bytes: [nav, ...r].reduce((s, r) => s + r.transferSize, 0),
          frames: gaps.length,
          over50: gaps.filter((x) => x > 50).length,
          p95ms: +gaps.sort((a, b) => a - b)[Math.floor(0.95 * gaps.length)].toFixed(1),
        }
      })
      results.push({ width, ...m, errors })
      console.log(width, m.lcp, m.cls, m.bytes)
      await p.close()
    }
  }
  fs.writeFileSync(
    '.runtime/results/rendimiento-' + name + '.json',
    JSON.stringify({ chrome: b.version(), results }, null, 2),
  )
} finally {
  await b.close()
}
