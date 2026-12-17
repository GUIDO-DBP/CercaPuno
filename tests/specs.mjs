import './output.mjs'
import { db, close, credentials, serve, stop } from './setup.mjs'
import { app } from '../server/app.mjs'
import { coverage } from '../server/technical.mjs'
import request from 'supertest'
import { chromium } from 'playwright'
import write from 'write-excel-file/node'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = '.runtime/results/'
const results = [],
  pass = (id, test) => {
    console.log(id, test)
    results.push({ id, test })
  }
const agent = () => request.agent(app),
  a = agent(),
  b = agent(),
  admin = agent(),
  visitor = agent()
async function read(path, user = visitor, status = 200) {
  const r = await user.get('/api/' + path)
  assert.equal(r.status, status, path + ' ' + r.text?.slice(0, 160))
  return r.body
}
async function post(user, path, payload, status = 200) {
  const r = await user
    .post('/api/' + path)
    .set('x-cerca', '1')
    .send(payload)
  assert.equal(r.status, status, path + ' ' + r.text.slice(0, 160))
  return r.body
}
const match = async (q) => (await read('products?q=' + encodeURIComponent(q))).items.map((p) => p.id)
const base = 'http://127.0.0.1:4181'
let child, browser
try {
  const report = await coverage()
  assert.equal(report.length, 64)
  const spatula = await read('products/45')
  assert.equal(spatula.attributes.color, 'Naranja')
  assert.equal(spatula.attributes.uso, 'Repostería')
  assert.equal(
    report.reduce((n, p) => n + p.offers, 0),
    130,
  )
  assert(report.every((p) => p.quality === 'Completa' && p.filled >= 3))
  fs.writeFileSync(dir + 'cobertura.json', JSON.stringify(report, null, 2))
  pass(64, '64 fichas con foto, descripción y campos requeridos y recomendados. 130 ofertas')
  const search = []
  for (const [pid, queries] of [
    [6, ['Memoria RAM DDR4 8 GB 3200 MHz', 'RAM 8GB DDR 4 DIMM', 'RAM 8 gigas']],
    [1, ['Cable HDMI 5 metros 4K', 'HDMI 5m 2.0']],
    [4, ['Teclado mecánico 60 %', 'teclado 60%']],
    [42, ['Recipiente de plástico 2 litros', 'taper 2L']],
    [49, ['Cuaderno cuadriculado 100 hojas']],
    [8, ['cargador USB C 20 vatios', 'cargador USB-C 20W']],
    [
      0,
      [
        'HDMI 15m',
        'HDMI 5m 8K',
        'RAM DDR5 8GB',
        'RAM 8GB SO-DIMM',
        'RAM 8GB 200MHz',
        'Recipiente 12L',
        'Cargador USB-C 65 W',
        'Teclado 65%',
        'Cuaderno 10 hojas',
      ],
    ],
  ]) {
    for (const q of queries) {
      const ids = await match(q)
      search.push({ q, ids })
      assert.deepEqual(ids, pid ? [pid] : [], q)
    }
  }
  fs.writeFileSync(dir + 'consultas-tecnicas.json', JSON.stringify(search, null, 2))
  pass(65, '21 búsquedas con unidades, sinónimos y especificaciones incompatibles')
  const ram = await read('products/6'),
    charger = await read('products/8')
  const filters = await read('spec-filters?category=1&family=' + ram.family_id)
  const capacity = filters.filters.find((d) => d.label === 'Capacidad')
  const filter = 'products?category=1&family=' + ram.family_id + '&attr_' + capacity.id + '='
  assert.equal((await read(filter + capacity.options[0].id)).items[0].id, 6)
  assert.equal((await read(filter + '128gb')).total, 0)
  assert(!filters.filters.some((d) => d.label === 'Rayado'))
  pass(66, 'Filtros de capacidad obtenidos de MySQL y descarte de valor incompatible')
  for (const [user, role] of [
    [a, 'comerciante'],
    [b, 'tienda2'],
    [admin, 'admin'],
  ])
    await post(user, 'auth/login', credentials(role))
  const draft = await post(a, 'business/draft', {
    category_id: 1,
    name: 'Cargador de ensayo',
    family_id: charger.family_id,
    attributes: { potencia: '' },
  })
  assert(!(await match('cargador de ensayo')).length)
  assert(!(await read('business', b)).drafts.length)
  await post(b, 'business/draft', { draft_id: draft.id, name: 'Otro' }, 403)
  pass(67, 'Borrador incompleto privado y aislado entre comerciantes')
  const item = {
    store_id: 1,
    category_id: 1,
    sub: 'Energía',
    family_id: charger.family_id,
    name: 'Cargador de ensayo',
    description: 'Prototipo para probar el registro por especificaciones.',
    brand: 'Muestra',
    model: 'CX',
    attributes: { puerto: 'USB-C', potencia: '65', protocolo: 'PD' },
    cents: 5400,
    stock: 'Disponible',
    draft_id: draft.id,
  }
  for (const change of [
    { attributes: { puerto: 'USB-C' } },
    { category_id: 6 },
    { attributes: { ...item.attributes, potencia: '-10' } },
    { attributes: { ...item.attributes, gb: '8' } },
    { name: 'Cargador de 20 W' },
    { family_id: ram.family_id, attributes: { ddr: 'DDR9', gb: 8 } },
  ])
    await post(a, 'business/add', { ...item, ...change }, 400)
  pass(68, 'Rechazo de atributos ausentes, ajenos, negativos, conflictivos y opciones inválidas')
  const created = await post(a, 'business/add', item)
  const pid = created.product_id
  assert(!(await read('business', a)).drafts.length)
  for (const q of ['Cargador USB-C 65 W', 'Cargador USB C 65 vatios', 'cargador 65W'])
    assert.deepEqual(await match(q), [pid], q)
  assert.equal((await read('products/' + pid)).attributes.potencia, '65')
  pass(69, 'Alta comercial de 65 W desde borrador, ficha pública y búsqueda sin potencia en el título')
  const edit = {
    ...item,
    id: pid,
    specs: 'No usar el perfil de 45 W',
    attributes: { ...item.attributes, protocolo: 'Power Delivery', voltaje: 20 },
  }
  await post(a, 'business/product', edit)
  assert.deepEqual(await match('Cargador 65W 20 V'), [pid])
  await post(b, 'business/product', edit, 403)
  await post(b, 'business/add', { product_id: pid, store_id: 2, cents: 5100, stock: 'Disponible' })
  await post(a, 'business/product', edit, 400)
  await post(a, 'business/correct', { id: pid, note: 'Confirmar el perfil de corriente de 3,25 A.' })
  const proposal = (await read('quality', admin)).requests[0]
  const correction = {
    ...edit,
    attributes: { ...edit.attributes, corriente: 3.25 },
    reason: 'Validación en base temporal',
    request_id: proposal.id,
  }
  await post(a, 'quality/correccion', correction, 403)
  await post(admin, 'quality/correccion', correction)
  await post(admin, 'quality/correccion', correction, 409)
  assert.equal((await read('products/' + pid)).attributes.corriente, '3.25')
  assert.equal((await db('SELECT id FROM profile_history WHERE product_id=?', [pid])).length, 2)
  pass(70, 'Edición, bloqueo de ficha compartida, propuesta y corrección auditada una sola vez')
  const addField = {
    family_id: charger.family_id,
    label: 'Indicador',
    kind: 'boolean',
    code: 'indicador',
    priority: 'optional',
    reason: 'Campo de ensayo',
  }
  await post(a, 'quality/atributo', addField, 403)
  await post(admin, 'quality/atributo', addField)
  assert((await read('families/' + charger.family_id)).some((d) => d.code === 'indicador'))
  pass(71, 'Extensión de atributos restringida a administración')
  const header = [
    'name',
    'category_id',
    'family_id',
    'sub',
    'description',
    'attr_gb',
    'attr_ddr',
    'attr_mhz',
    'cents',
    'stock',
  ]
  async function batch(name, buffer, confirm) {
    let req = a
      .post('/api/business/' + (confirm ? 'import' : 'preview'))
      .set('x-cerca', '1')
      .field('store_id', '1')
    if (confirm) req = req.field('confirm', confirm)
    return (await req.attach('file', buffer, name).expect(200)).body
  }
  for (const [ext, n] of [
    ['csv', 16],
    ['xlsx', 32],
  ]) {
    const template = 'business/template/' + ram.family_id + '?format=' + ext
    await read(template, b, 403)
    const r = await a
      .get('/api/' + template)
      .buffer(true)
      .parse((res, done) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => done(null, Buffer.concat(chunks)))
      })
      .expect(200)
    const columns =
      ext === 'csv'
        ? r.body.toString('utf8')
        : (await (await import('read-excel-file/node')).default(r.body))[0].data[0]
    assert(columns.includes('attr_ddr'))
    const table = [
      header,
      [
        'Memoria RAM QA ' + n,
        1,
        ram.family_id,
        'Componentes',
        'Ampliación de ensayo',
        n,
        'DDR4',
        3200,
        19900,
        'Disponible',
      ],
    ]
    const buffer =
      ext === 'csv'
        ? Buffer.from(table.map((l) => l.join(',')).join('\n'))
        : await write(table.map((row) => row.map((value) => ({ value })))).toBuffer()
    const file = 'atributos.' + ext
    const pre = await batch(file, buffer)
    assert.deepEqual(pre.errors, [])
    assert.equal(pre.rows[0].attributes.gb, String(n))
    await batch(file, buffer, pre.fingerprint)
    assert.equal((await match('RAM DDR4 ' + n + ' GB 3200 MHz')).length, 1)
  }
  const invalid = await batch(
    'err.csv',
    Buffer.from(
      header.join(',') + '\nRAM,1,' + ram.family_id + ',Componentes,Ensayo,8,DDR9,100,9000,Disponible',
    ),
  )
  assert(invalid.errors[0].includes('Fila 2'))
  pass(72, 'Plantillas Pro, vista previa, importación CSV y XLSX con atributos y error por fila')
  assert.equal((await read('technical?ids=8,' + pid)).length, 2)
  for (const ids of ['1,6', '2,2', '2', '1,2,3,4,5']) await read('technical?ids=' + ids, visitor, 400)
  const more = await match('RAM DDR4 3200 MHz')
  assert.equal((await read('technical?ids=' + more.join(','))).length, 3)
  pass(73, 'Comparación por familia, límite de selección y rechazo de productos incompatibles')
  child = await serve()
  const getRemote = async (path) => (await fetch(base + '/api/' + path)).json()
  assert.equal((await getRemote('products/' + pid)).attributes.voltaje, '20')
  await stop(child)
  child = await serve()
  assert.equal((await getRemote('products/' + pid)).attributes.voltaje, '20')
  assert.equal((await getRemote('products?q=cargador+65W')).items[0].id, pid)
  pass(74, 'Ficha y búsqueda por potencia conservadas en dos procesos Node')
  browser = await chromium.launch({ channel: 'chrome' })
  const errors = []
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const go = async (path, sel) => {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' })
    await page.locator(sel).first().waitFor()
    await page.evaluate(() => document.fonts.ready)
  }
  const snap = async (name, sel) => {
    await page.waitForTimeout(450)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    if (!sel)
      await page.evaluate(() => {
        document.activeElement?.blur()
        scrollTo(0, 0)
      })
    await page.waitForTimeout(260)
    const target = sel ? page.locator(sel).first() : page
    await target.screenshot({ path: dir + 'ficha-' + name + '.png', animations: 'disabled', fullPage: !sel })
  }
  for (const [id, label] of [
    [4, 'teclado'],
    [6, 'ram'],
    [1, 'hdmi'],
    [42, 'bazar'],
  ]) {
    await go('/producto/' + id, '.specList')
    assert((await page.locator('.highlights dd').count()) >= 3)
    assert.equal(await page.locator('.thumbs button').count(), 0)
    await snap(label)
  }
  await page.locator('.zoomPhoto').click()
  await page.locator('dialog .enlarged').waitFor()
  await page.keyboard.press('Escape')
  pass(75, 'Cuatro fichas en Chrome, destacados, foto única y ampliación con Escape')
  await go('/explorar?q=' + encodeURIComponent('Memoria RAM DDR4 8 GB 3200 MHz'), '.card')
  await snap('busqueda')
  await page.locator('[name=category]').selectOption('1')
  await page.locator('[name=family]').selectOption(String(ram.family_id))
  await page.locator('[name=attr_' + capacity.id + ']').selectOption('8gb')
  await page.locator('.listing aside .btn').click()
  await page.locator('.card').first().waitFor()
  await page.waitForURL(/attr_/)
  await snap('filtros')
  await go('/producto/2', '#modelos')
  await page.locator('#modelos input').first().check()
  await page.locator('.different').first().waitFor()
  await snap('comparativa', '#modelos')
  await snap('ofertas', '#ofertas')
  pass(76, 'Filtros reales y dos comparadores diferenciados en navegador')
  await page.setViewportSize({ width: 360, height: 800 })
  await go('/producto/6', '.specList')
  await snap('movil')
  await page.locator('.specNav a').first().click()
  assert(page.url().endsWith('#ficha'))
  await page.locator('.techSection a').click()
  await page.locator('.toolbar button').first().click()
  await page.locator('[name=attr_' + capacity.id + ']').waitFor()
  await page.keyboard.press('Escape')
  pass(77, 'Navegación móvil entre ficha técnica y filtros por tipo a 360 px')
  await page.setViewportSize({ width: 1440, height: 1050 })
  assert(
    (
      await page.request.post(base + '/api/auth/login', {
        headers: { 'x-cerca': '1' },
        data: credentials('comerciante'),
      })
    ).ok(),
  )
  await go('/panel?v=nuevo', '[name=family_id]')
  await page.locator('[name=family_id]').selectOption(String(charger.family_id))
  await page.locator('[name=attr_potencia]').waitFor()
  await page.locator('[name=family_id]').selectOption(String(ram.family_id))
  await page.locator('[name=attr_gb]').fill('64')
  assert.equal(await page.locator('[name=attr_potencia]').count(), 0)
  await page.locator('[name=attr_ddr]').selectOption('DDR5')
  await page.locator('[name=attr_mhz]').fill('5200')
  await page.locator('[name=attr_modulo]').selectOption('DIMM')
  await page.locator('[name=name]').fill('Memoria RAM de ensayo')
  await page.locator('[name=sub]').fill('Componentes')
  await page.locator('[name=description]').fill('Módulo de prueba para equipo de escritorio.')
  await page.locator('[name=price]').fill('290')
  await snap('formulario')
  await page.getByText('Guardar borrador', { exact: true }).click()
  await page.waitForURL(/draft=/)
  await page.locator('[name=attr_gb]').waitFor()
  assert.equal(await page.locator('[name=attr_gb]').inputValue(), '64')
  await page.getByText('Publicar oferta', { exact: true }).click()
  await page.waitForURL(/v=productos/)
  const [newId] = await match('RAM DDR5 64 GB 5200 MHz')
  assert(newId)
  await go('/producto/' + newId, '.specList')
  assert((await page.locator('.specList').innerText()).includes('5200 MHz'))
  assert.equal((await read('technical?ids=' + [...more, newId].join(','))).length, 4)
  assert.deepEqual(errors, [])
  pass(
    78,
    'Cambio de formulario, borrador, publicación comercial en Chrome, relectura pública y cuatro productos',
  )
  const images = []
  for (const name of ['1', '4']) {
    const r = await a
      .post('/api/business/upload')
      .set('x-cerca', '1')
      .attach('photo', 'public/demo/' + name + '.webp')
      .expect(200)
    images.push(r.body.url)
  }
  const sample = {
    category_id: 1,
    sub: 'Prueba',
    name: 'Galería de ensayo',
    description: 'Material para probar dos fotos diferentes.',
    store_id: 1,
    stock: 'Por confirmar',
    cents: 150,
  }
  await post(a, 'business/add', { ...sample, photos: [images[0], images[0]] }, 403)
  const gallery = await post(a, 'business/add', { ...sample, photos: images })
  await go('/producto/' + gallery.product_id, '.thumbs button')
  await page.locator('.thumbs button').nth(1).click()
  assert.equal(await page.locator('.zoomPhoto img').getAttribute('src'), images[1])
  pass(79, 'Rechazo de foto repetida y cambio de miniatura en galería de prueba')
  const control = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  assert(
    (
      await control.request.post(base + '/api/auth/login', {
        headers: { 'x-cerca': '1' },
        data: credentials('admin'),
      })
    ).ok(),
  )
  await control.goto(base + '/panel?v=quality')
  await control.locator('.qualitySummary').waitFor()
  await control.locator('.qualitySummary button').last().click()
  await control.locator('.adminrow button').first().click()
  await control.locator('dialog [name=family_id]').waitFor()
  await control.keyboard.press('Escape')
  await control.locator('.schema summary').first().click()
  await control.locator('.schema [name=family_id]').selectOption(String(ram.family_id))
  await control.locator('.schema [name=label]').last().waitFor()
  await control.screenshot({ path: dir + 'ficha-calidad.png', animations: 'disabled' })
  pass(80, 'Administración en Chrome, filtro de pendientes, detalle y esquema RAM')
  assert.deepEqual(await match('Cargador de ensayo 45W'), [])
  assert((await match('audífonos con micrófono')).includes(2))
  assert(!(await match('audífonos sin micrófono')).includes(2))
  assert((await match('audífonos sin cancelación de ruido')).includes(28))
  pass(81, 'Prioridad de medidas estructuradas y búsquedas de presencia y ausencia de características')
  fs.writeFileSync(dir + 'fichas.json', JSON.stringify(results, null, 2))
} finally {
  await browser?.close()
  if (child?.exitCode === null && !child.killed) await stop(child)
  await close()
}
