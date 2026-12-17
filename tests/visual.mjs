import './output.mjs'
import { close, serve, stop, credentials, db } from './setup.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
const child = await serve()
const base = 'http://127.0.0.1:4181'
const dir = '.runtime/results/'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = [],
  cases = [],
  views = []
const pass = (id, test) => {
  console.log(id, test)
  cases.push({ id, test })
}
const create = async (role) => {
  const p = await browser.newPage({
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    viewport: { width: 1440, height: 960 },
  })
  p.setDefaultTimeout(13000)
  p.on('pageerror', (e) => errors.push(e.message))
  if (role) {
    const res = await p.request.post(base + '/api/auth/login', {
      headers: { 'x-cerca': '1' },
      data: credentials(role),
    })
    assert(res.ok())
  }
  return p
}
const go = async (p, path, selector = 'main') => {
  await p.goto(base + path, { waitUntil: 'domcontentloaded' })
  await p.locator(selector).first().waitFor()
  await p.evaluate(() => document.fonts.ready)
}
try {
  const p = await create()
  await go(p, '/', '.hero')
  assert.equal(await p.locator('.demo').count(), 0)
  assert((await p.locator('footer').innerText()).includes('ficticios'))
  assert.equal(await p.locator('.hero h1').textContent(), 'Todo está más cerca.')
  assert(
    !(await p.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('mapview-')),
    )),
  )
  pass(54, 'Inicio sin franja, aviso de muestra y carga diferida del mapa')
  await p.locator('.card').first().waitFor()
  await p.evaluate(() => scrollTo(0, 720))
  await p.waitForTimeout(420)
  await p.locator('header.compact .quick').click()
  assert(await p.locator('.finder input').evaluate((e) => e === document.activeElement))
  await p.locator('.finder [role=option]').first().waitFor()
  assert((await p.locator('.finder [role=option]').first().innerText()).includes('Categoría'))
  await p.keyboard.press('Escape')
  await p.locator('.finder [role=option]').first().waitFor({ state: 'detached' })
  pass(55, 'Cabecera compacta, foco, sugerencias de categoría y Escape')
  await p.setViewportSize({ width: 360, height: 800 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await go(p, '/explorar', '.card')
  await p.locator('.toolbar button').click()
  await p.locator('.closeFilter').waitFor()
  assert.equal(await p.locator('.listing aside').evaluate((e) => getComputedStyle(e).animationName), 'none')
  await p.keyboard.press('Escape')
  await p.locator('.closeFilter').waitFor({ state: 'hidden' })
  await p.locator('.card .heart').first().click()
  assert.equal(await p.locator('.card .heart').first().getAttribute('aria-pressed'), 'true')
  pass(56, 'Movimiento reducido, cierre de filtros y favorito en móvil')
  await p.locator('.card a').nth(8).click()
  await p.locator('.related .card').first().waitFor()
  const pid = new URL(p.url()).pathname
  assert(!(await p.locator('.related .card a').evaluateAll((a) => a.map((x) => x.pathname))).includes(pid))
  await p.goBack()
  await p.locator('.card').first().waitFor()
  await p.waitForFunction(() => scrollY > 120)
  pass(57, 'Relacionados excluyen la ficha activa y el catálogo recupera el desplazamiento')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await go(p, '/identidad/portadas.html', 'form')
  for (const id of ['a', 'b']) {
    await p.locator('#' + id + ' input').fill('HDMI')
    await p.locator('#' + id + ' button').click()
    await p.waitForURL(/explorar\?q=HDMI/)
    await p.locator('.card').first().waitFor()
    await go(p, '/identidad/portadas.html', 'form')
  }
  pass(58, 'Ambas portadas enlazan con el buscador real')
  await go(p, '/negocios', '.plans')
  assert(
    await p.locator('.business img').evaluate(async (e) => {
      await e.decode()
      return e.naturalWidth > 900
    }),
  )
  assert.equal(await p.locator('.plans article').count(), 3)
  pass(59, 'Captura del panel en Negocios y tres planes')
  const merchant = await create('comerciante'),
    admin = await create('admin')
  await go(admin, '/panel', '.record')
  await admin.locator('.record button.link').first().click()
  await admin.locator('.recordDetails').waitFor()
  await admin.locator('.recordDetails button').click()
  await admin.locator('.recordDetails').waitFor({ state: 'hidden' })
  pass(60, 'Apertura y cierre del detalle de moderación')
  const widthSet = [1920, 1440, 1280, 768, 390, 360]
  const routes = [
    [p, 'inicio', '/', '.hero'],
    [p, 'catalogo', '/explorar', '.card'],
    [p, 'resultados', '/explorar?q=HDMI', '.summaryOffer'],
    [p, 'detalle', '/producto/1', '.comparison'],
    [p, 'comparador', '/producto/1', '#ofertas'],
    [p, 'mapa', '/comercios', '.shopList'],
    [p, 'perfil', '/comercio/1', '.profileSplit'],
    [p, 'favoritos', '/favoritos', '.card'],
    [p, 'cuenta', '/cuenta', '.form'],
    [p, 'negocios', '/negocios', '.business'],
    [p, 'planes', '/negocios', '.plans'],
    [p, 'identidad', '/identidad/', 'section'],
    [p, 'portadas', '/identidad/portadas.html', 'form'],
    [merchant, 'panel', '/panel', '.metrics'],
    [merchant, 'gestion', '/panel?v=productos', '.stock'],
    [merchant, 'estadisticas', '/panel?v=stats', '.charts'],
    [admin, 'administracion', '/panel', '.records'],
  ]
  for (const [page, name, path, selector] of routes) {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await go(page, path, selector)
    for (const width of widthSet) {
      const height =
        width === 1920 ? 1080 : width === 768 ? 1024 : width === 360 ? 800 : width === 390 ? 844 : 940
      await page.setViewportSize({ width, height })
      if (name === 'mapa' && width === 390) await page.locator('.switchMap').click()
      if (['perfil', 'mapa'].includes(name)) await page.locator('.leaflet-tile-loaded').first().waitFor()
      if (['planes', 'comparador'].includes(name))
        await page
          .locator(selector)
          .first()
          .evaluate((e) => e.scrollIntoView({ block: 'start' }))
      else await page.evaluate(() => scrollTo(0, 0))
      await page.waitForTimeout(width === 1920 ? 600 : 290)
      const info = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        broken: [...document.images]
          .filter((i) => i.complete && !i.naturalWidth && !i.classList.contains('leaflet-tile'))
          .map((i) => i.src),
        clipped: [...document.querySelectorAll('button,h1,h2,h3,nav a,.toolbar,.link')]
          .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 3)
          .map((e) => e.innerText.slice(0, 45)),
      }))
      views.push({ name, width, height, ...info })
      if (info.scroll > width || info.broken.length || info.clipped.length) console.log(name, width, info)
      const folder = dir + 'pantallas/' + width
      fs.mkdirSync(folder, { recursive: true })
      await page.screenshot({ path: folder + '/' + name + '.jpg', quality: 86, animations: 'disabled' })
    }
    console.log(name)
  }
  fs.writeFileSync(dir + 'pantallas.json', JSON.stringify(views, null, 2))
  assert(views.every((v) => v.scroll <= v.width && !v.broken.length && !v.clipped.length))
  assert.deepEqual(errors, [])
  pass(61, '17 vistas en 6 anchos sin desborde del documento ni imágenes locales rotas')
  const schema = process.env.DB_NAME.replace('_demo', '_prodcheck')
  await db('CREATE DATABASE ' + schema + ' CHARACTER SET utf8mb4')
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://prueba.invalid',
    MAIL_FROM: '',
    SMTP_URL: '',
  }
  const invalid = spawnSync(process.execPath, ['server/migrate.mjs'], { env, encoding: 'utf8' })
  assert(invalid.status !== 0 && invalid.stderr.includes('Revisa entorno'))
  Object.assign(env, { DEMO: 'false', DB_NAME: schema })
  const check = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import {pool,db} from './server/db.mjs'
 import assert from 'node:assert/strict'
 import request from 'supertest'
 await import('./server/migrate.mjs')
 const {app}=await import('./server/app.mjs')
 const result=await request(app).get('/api/init').expect(200)
 assert.equal(result.body.demo,false)
 assert.equal(result.body.stores.length,0)
 assert.equal((await db('SELECT COUNT(*) n FROM users'))[0].n,0)
 assert.equal((await db('SELECT COUNT(*) n FROM products'))[0].n,0)
 assert(result.headers['content-security-policy'].includes("img-src 'self' data: https://tile.openstreetmap.org"))
 await request(app).post('/api/auth/recover').set('x-cerca','1').set('origin',process.env.APP_ORIGIN).send({email:'prueba@demo.test'}).expect(503)
 await assert.rejects(import('./server/seed.mjs'),/Solo demo/)
 await pool.end()`,
    ],
    { env, encoding: 'utf8' },
  )
  assert.equal(check.status, 0, check.stderr)
  pass(62, 'Producción local vacía, sembrado bloqueado, sin SMTP y rechazo de configuración demo')
  fs.writeFileSync(dir + 'visual.json', JSON.stringify({ cases, errors }, null, 2))
} finally {
  await browser.close()
  await stop(child)
  await close()
}
