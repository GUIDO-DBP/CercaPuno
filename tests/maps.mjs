import './output.mjs'
import { chromium } from 'playwright'
import { close, serve, stop, credentials, db } from './setup.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const results = [],
  errors = [],
  dir = '.runtime/results/',
  base = 'http://127.0.0.1:4181'
const child = await serve()
const profile = await chromium.launchPersistentContext('.runtime/maps-chrome-tests', {
  channel: 'chrome',
  viewport: { width: 1280, height: 900 },
  locale: 'es-PE',
  timezoneId: 'America/Lima',
})
const p = await profile.newPage()
p.setDefaultTimeout(12000)
p.on('pageerror', (e) => errors.push([p.url(), e.stack]))
const go = async (path) => {
  await p.goto(base + path, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('main')
  await p.evaluate(() => document.fonts.ready)
}
async function snap(name, fullPage = false) {
  await p.waitForTimeout(450)
  await p.screenshot({ path: dir + name + '.png', animations: 'disabled', fullPage })
  console.log(name)
}
const pass = (id, description) => {
  results.push({ id, description })
  console.log(id, description)
}
async function tiles() {
  await p.waitForTimeout(400)
  await p
    .waitForFunction(
      () => {
        const tiles = [...document.querySelectorAll('.leaflet-tile')]
        return tiles.length && tiles.every((i) => i.complete && i.naturalWidth)
      },
      null,
      { timeout: 18000 },
    )
    .catch(async (err) => {
      await p.screenshot({ path: '.runtime/diagnostico.png' })
      const count = await p.locator('.leaflet-tile-loaded').count()
      console.log('Teselas cargadas', count)
      if (!count) throw err
    })
  await p.waitForTimeout(350)
}
async function fits() {
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url())
}
try {
  await p.goto(base + '/identidad/')
  await snap('identidad', true)
  assert.equal(await p.locator('section').count(), 4)
  await profile.clearCookies()
  await p.goto(base + '/identidad/')
  await p.evaluate(() => localStorage.clear())
  await go('/')
  for (const n of [192, 512])
    assert.equal(
      await p.evaluate(async (n) => {
        const i = new Image()
        i.src = '/icon-' + n + '.png'
        await i.decode()
        return i.width
      }, n),
      n,
    )
  assert(
    await p.evaluate(
      async () =>
        (await (await fetch('/marca.svg')).text()) === (await (await fetch('/identidad/B.svg')).text()),
    ),
  )
  pass(42, 'Cuatro propuestas, favicon de local e iconos 192 y 512')
  await p.locator('.street a[href="/comercios"]').click()
  await p.locator('.pin').first().waitFor()
  assert.equal(await p.locator('.pin').count(), 10)
  await tiles()
  await snap('mapa')
  await p.locator('#shop2 button').click()
  await p.locator('[data-shop="2"].selected').waitFor()
  await p.locator('[data-shop="4"]').click()
  await p.locator('#shop4.picked').waitFor()
  await p.getByText('Circuito Andino', { exact: true }).first().waitFor()
  await tiles()
  await snap('mapa-seleccion', true)
  pass(43, '10 marcadores y selección bidireccional')
  await p.locator('.leaflet-control-zoom-out').click()
  await p.locator('.cluster').first().waitFor()
  await p.locator('.cluster').first().click()
  await p.waitForFunction(() => document.querySelectorAll('.pin').length === 10)
  pass(63, 'Agrupar posiciones al alejar y separar pulsando el grupo')
  await p.locator('.leaflet-control-zoom-in').click()
  await p.waitForTimeout(500)
  await p.locator('.leaflet-control-zoom-out').click()
  await p.locator('.mapFilters select').first().selectOption('1')
  await p.locator('.mapFilters select').nth(1).selectOption('Disponible')
  await p.locator('.mapFilters select').last().selectOption('1')
  await p.waitForTimeout(500)
  const count = await p.locator('.pin').count()
  assert(count > 0 && count < 10 && count === (await p.locator('.shopList article').count()))
  await p.locator('.location').click()
  const cdp = await profile.newCDPSession(p)
  await cdp.send('Browser.setPermission', {
    permission: { name: 'geolocation' },
    setting: 'denied',
    origin: base,
    browserContextId: (await cdp.send('Target.getTargetInfo')).targetInfo.browserContextId,
  })
  await p.getByText('Usar mi ubicación').click()
  await p.getByText(/No pudimos ubicarte/).waitFor()
  await p.getByText('Bellavista', { exact: true }).click()
  await p.locator('.location').filter({ hasText: 'Bellavista' }).waitFor()
  await p.locator('.shopList article').first().waitFor()
  pass(44, 'Zoom, filtros, GPS rechazado y ubicación manual')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('.switchMap').filter({ hasText: 'Mapa' }).click()
  await tiles()
  await snap('mapa-movil')
  await fits()
  await p.locator('.switchMap').click()
  await p.locator('.shopList').waitFor()
  pass(45, 'Cambio lista y mapa móvil')
  await p.setViewportSize({ width: 1280, height: 960 })
  await go('/comercio/1')
  await tiles()
  await snap('perfil', true)
  await go('/producto/1')
  await p.locator('.comparison').first().waitFor()
  for (const value of ['price', 'km', 'date', 'status']) {
    await p.locator('.compareTools select').selectOption(value)
    const data = await p.locator('.comparison .offer').allTextContents()
    assert.equal(data.length, 3)
    if (value === 'price') assert(data[0].includes('27.00'))
    if (value === 'status') assert(data.at(-1).includes('Por confirmar'))
  }
  await p.locator('.comparison input').nth(0).check()
  await p.locator('.comparison input').nth(1).check()
  await p.locator('.compareTools button').first().click()
  assert.equal(await p.locator('.comparison').count(), 2)
  await p.locator('#ofertas').scrollIntoViewIfNeeded()
  await snap('seleccion')
  await p.getByText('Ver en mapa').click()
  await tiles()
  assert.equal(await p.locator('.pin').count(), 2)
  await p.locator('.pin').first().click()
  await p.locator('.mapInfo .offer').waitFor()
  await p.locator('.mapShell').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await tiles()
  await snap('mapa-ofertas')
  pass(46, 'Perfil, cuatro órdenes, selección de dos y mapa de ofertas')
  await go('/explorar?q=Cabel+HDMI')
  await p.getByText('cable hdmi', { exact: true }).first().waitFor()
  await snap('ortografia')
  await go('/explorar?category=1&max=22')
  await p.locator('.chips button').first().click()
  assert(!p.url().includes('category='))
  pass(47, 'Sugerencia visible y filtro individual eliminable')
  await go('/cuenta')
  const user = credentials('comerciante')
  await p.locator('input[name=email]').fill(user.email)
  await p.locator('input[name=password]').fill(user.password)
  await p.locator('form button.btn').click()
  await p.waitForURL(/panel/)
  await go('/panel?v=local')
  await p.getByText('Editar', { exact: true }).click()
  await p.locator('.picker .mapCanvas.leaflet-container').scrollIntoViewIfNeeded()
  await tiles()
  const old = await p.locator('[name=lat]').inputValue()
  const pin = p.locator('.picker .pin')
  const box = await pin.boundingBox()
  await p.mouse.move(box.x + 16, box.y + 16)
  await p.mouse.down()
  await p.mouse.move(box.x + 75, box.y + 68, { steps: 12 })
  await p.mouse.up()
  const lat = Number(await p.locator('[name=lat]').inputValue())
  assert.notEqual(lat, +old)
  await snap('ubicacion-comercio')
  await p.locator('input[name=phone]').fill('000000000')
  await Promise.all([p.waitForEvent('load'), p.getByText('Guardar local', { exact: true }).click()])
  const [store] = await db('SELECT lat,state FROM stores WHERE id=1')
  assert.equal(store.lat, lat)
  assert.equal(store.state, 'Pendiente')
  pass(48, 'Arrastre del marcador, persistencia SQL y vuelta a revisión')
  await go('/panel?v=productos')
  await p.locator('.batchPanel summary').first().click()
  await p.locator('.batchPanel input[type=file]').setInputFiles('public/plantilla.xlsx')
  await p.locator('.batchPanel form button').click()
  await p.getByText('Confirmar importación').waitFor()
  await p.locator('.batchPanel').scrollIntoViewIfNeeded()
  await snap('importacion')
  await Promise.all([p.waitForEvent('load'), p.getByText('Confirmar importación').click()])
  await p.getByText('Ejemplo de prueba', { exact: true }).waitFor()
  pass(49, 'Vista previa y confirmación XLSX en el navegador')
  for (const width of [360, 390, 768, 1280, 1440]) {
    await p.setViewportSize({ width, height: 850 })
    for (const path of [
      '/panel',
      '/panel?v=productos',
      '/panel?v=nuevo',
      '/panel?v=stats',
      '/panel?v=plan',
      '/panel?v=local',
      '/explorar?q=hdmi',
      '/favoritos',
      '/comercios',
      '/comercio/2',
      '/cuenta',
    ]) {
      await go(path)
      await p.waitForTimeout(250)
      await fits()
      if (width === 360 && path === '/panel?v=productos') await snap('panel-movil')
    }
  }
  pass(50, '11 vistas adicionales en cinco anchos')
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort())
  await go('/comercios')
  await p.getByText(/No se cargó parte/).waitFor()
  assert((await p.locator('.shopList article').count()) > 0)
  pass(51, 'Fallo cartográfico controlado con direcciones accesibles')
  assert.deepEqual(errors, [])
  fs.writeFileSync(dir + 'mapas.json', JSON.stringify(results, null, 2))
} finally {
  await profile.close()
  await stop(child)
  await close()
}
