import './output.mjs'
import { close, credentials, serve, stop } from './setup.mjs'
import { chromium } from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:4181',
  dir = '.runtime/results/'
let child, b, profile
const errors = [],
  measurements = [],
  sizes = []
try {
  child = await serve()
  b = await chromium.launch({ channel: 'chrome' })
  const page = async () => {
    const p = await b.newPage({
      viewport: { width: 1440, height: 960 },
      locale: 'es-PE',
      timezoneId: 'America/Lima',
    })
    p.setDefaultTimeout(8000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url())
    })
    return p
  }
  const go = async (p, path) => {
    await p.goto(base + path, { waitUntil: 'load' })
    await p.locator('main').waitFor()
    await p.evaluate(() => document.fonts.ready)
  }
  const snap = async (p, name, fullPage = false) => {
    await p.waitForTimeout(300)
    await p.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.images].map((i) => {
          if (i.getBoundingClientRect().top < innerHeight) return i.decode().catch(() => {})
        }),
      )
    })
    await p.screenshot({ path: dir + name + '.png', animations: 'disabled', fullPage })
    console.log(name)
  }
  profile = await chromium.launchPersistentContext('.runtime/qa-' + Date.now(), {
    channel: 'chrome',
    viewport: { width: 1440, height: 960 },
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  })
  const p = await profile.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errors.push(e.message))
  await go(p, '/')
  await p.locator('.card').first().waitFor()
  await snap(p, 'inicio')
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Page.enable')
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await p.waitForTimeout(500)
  const install = await cdp.send('Page.getInstallabilityErrors')
  const manifest = await cdp.send('Page.getAppManifest')
  console.log(install, manifest.errors)
  assert(!install.installabilityErrors.length && !manifest.errors.length)
  for (const width of [1440, 1280, 768, 390, 360]) {
    await p.setViewportSize({ width, height: width < 700 ? 844 : 960 })
    for (const path of ['/', '/explorar', '/producto/1', '/negocios']) {
      await go(p, path)
      if (path === '/explorar') await p.locator('.card').first().waitFor()
      if (path === '/producto/1') await p.locator('.offer').first().waitFor()
      await p.waitForTimeout(150)
      const data = await p.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        loadMs: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
        bytes: performance.getEntriesByType('resource').reduce((s, r) => s + r.transferSize, 0),
      }))
      sizes.push({ path, ...data })
      if (data.scroll > width) console.log('Desborde', width, path, data)
      if (width === 390 && path === '/') await snap(p, 'movil')
      if (width === 768 && path === '/') await snap(p, 'tablet')
      if (width === 1280 && path === '/explorar') await snap(p, 'catalogo')
      if (width === 1440 && path === '/negocios') {
        await snap(p, 'negocios')
        await p.locator('.plans').scrollIntoViewIfNeeded()
        await snap(p, 'planes')
      }
    }
  }
  await go(p, '/')
  await p.getByLabel('Menú').click()
  await p.locator('nav a').first().click()
  await p.locator('.card').first().waitFor()
  await p.getByText('Filtros', { exact: true }).click()
  await p.locator('[name=category]').selectOption('1')
  await p.getByText('Aplicar filtros').click()
  await p.waitForURL(/category=1/)
  await p.locator('.card').first().waitFor()
  await snap(p, 'movil-catalogo')
  await p.setViewportSize({ width: 1440, height: 960 })
  await go(p, '/explorar')
  await p.locator('[name=category]').selectOption('1')
  await p.locator('[name=max]').fill('35')
  await p.locator('[name=status]').selectOption('Disponible')
  await p.getByText('Aplicar filtros').click()
  await p.waitForURL(/max=35/)
  await p.locator('.card').first().waitFor()
  await snap(p, 'filtros')
  await go(p, '/')
  const search = p.getByRole('combobox')
  await search.fill('HDMI 5m')
  await p.getByRole('option').first().waitFor()
  await search.press('ArrowDown')
  await snap(p, 'sugerencias')
  await search.press('Enter')
  await p.waitForURL(/explorar\?q=/)
  await p.locator('.card').first().waitFor()
  await snap(p, 'resultados')
  await p.locator('.heart').first().click()
  await p.locator('.card a').first().click()
  await p.locator('.offer').first().waitFor()
  assert.equal(await p.locator('.offer').count(), 3)
  assert.equal(await p.locator('.detail .heart').getAttribute('aria-pressed'), 'true')
  await snap(p, 'detalle', true)
  await p.locator('#ofertas').scrollIntoViewIfNeeded()
  await snap(p, 'comparacion')
  await p.locator('.offer button.outline').first().click()
  await p.locator('dialog').waitFor()
  assert((await p.locator('blockquote').innerText()).includes('HDMI'))
  assert.equal(await p.locator('a[href*=wa]').count(), 0)
  await snap(p, 'contacto')
  await p.keyboard.press('Escape')
  const login = async (role) => {
    const m = await page()
    await go(m, '/cuenta')
    const c = credentials(role)
    await m.locator('[name=email]').fill(c.email)
    await m.locator('[name=password]').fill(c.password)
    await m.locator('form button.btn').click()
    await m.waitForURL(/panel/)
    await m.locator('.metrics').first().waitFor()
    return m
  }
  for (const [role, id, label, price] of [
    ['comerciante', 1, 'hdmi', '31.00'],
    ['tienda6', 33, 'bazar', '1.75'],
  ]) {
    const m = await login(role)
    if (id === 1) {
      await snap(m, 'comerciante')
      await go(m, '/panel?v=nuevo')
      await m.locator('[name=stock]').waitFor()
      await snap(m, 'registro-producto', true)
      await go(m, '/panel?v=stats')
      await m.locator('.metrics').waitFor()
      await snap(m, 'estadisticas')
    }
    await go(p, '/producto/' + id)
    await p.locator('.offer').first().waitFor()
    await snap(p, label + '-antes', true)
    const name = await p.locator('h1').innerText()
    await go(m, '/panel?v=productos')
    const row = m.locator('.stock').filter({ hasText: name }).first()
    await row.waitFor()
    if (id === 1) await snap(m, 'mis-productos')
    await row.locator('input[type=number]').fill(price)
    await Promise.all([m.waitForEvent('load'), row.locator('form button').click()])
    await row.waitFor()
    await Promise.all([m.waitForEvent('load'), row.locator('select').selectOption('Agotado')])
    await row.waitFor()
    await go(p, '/explorar?q=' + encodeURIComponent(name))
    await p
      .locator('.summaryOffer')
      .filter({ hasText: 'S/ ' + price })
      .filter({ hasText: 'Agotado' })
      .waitFor()
    await snap(p, label + '-busqueda')
    await p.locator('.card a').first().click()
    await p
      .locator('.offer')
      .filter({ hasText: 'S/ ' + price })
      .filter({ hasText: 'Agotado' })
      .waitFor()
    await snap(p, label + '-despues', true)
    await m.close()
  }
  await stop(child)
  child = await serve()
  for (const [id, price] of [
    [1, '31.00'],
    [33, '1.75'],
  ]) {
    await go(p, '/producto/' + id)
    await p
      .locator('.offer')
      .filter({ hasText: 'S/ ' + price })
      .filter({ hasText: 'Agotado' })
      .waitFor()
  }
  await snap(p, 'persistencia-reinicio', true)
  const admin = await login('admin')
  await snap(admin, 'administracion')
  await admin.setViewportSize({ width: 360, height: 800 })
  for (const path of ['/panel', '/cuenta']) {
    await go(admin, path)
    await admin.waitForTimeout(350)
    assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path)
  }
  await p.context().setOffline(true)
  await p.goto(base + '/producto/1')
  await p.getByText('Sin conexión', { exact: true }).waitFor()
  await snap(p, 'sin-conexion')
  const results = { browser: b.version(), install, manifestErrors: manifest.errors, sizes, errors }
  fs.writeFileSync(dir + 'chrome.json', JSON.stringify(results, null, 2))
  assert.equal(errors.length, 0)
  assert(sizes.every((d) => d.scroll <= d.width))
  console.log('29, 32, dos recorridos con reinicio, modo sin conexión y 20 vistas OK')
} finally {
  await profile?.close()
  await b?.close()
  if (child && !child.killed) await stop(child)
  await close()
}
