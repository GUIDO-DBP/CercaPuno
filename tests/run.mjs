import './output.mjs'
import { db, close, credentials, serve, stop } from './setup.mjs'
import { app } from '../server/app.mjs'
import request from 'supertest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const results = []
const pass = (id, detail) => {
  results.push({ id, detail })
  console.log(id, detail)
}
const agent = () => request.agent(app)
const visitor = agent(),
  owner = agent(),
  admin = agent(),
  other = agent(),
  buyer = agent()
const post = async (a, path, b, status = 200) => {
  const r = await a
    .post('/api/' + path)
    .set('x-cerca', '1')
    .send(b)
  assert.equal(r.status, status, path + ' ' + r.text.slice(0, 160))
  return r.body
}
const get = async (a, path, status = 200) => (await a.get('/api/' + path).expect(status)).body
const items = async (q) => (await get(visitor, 'products?' + q)).items
const login = (a, role) => post(a, 'auth/login', credentials(role))
const update = (a, c, status) => post(a, 'business/edit', { changes: [c] }, status)
let child
try {
  assert.equal((await items('q=Cable+HDMI+de+5+metros'))[0].id, 1)
  pass('01', 'Cable HDMI de 5 metros → #1')
  for (const [q, id] of Object.entries({
    'HDMI 5m': 1,
    'USB C': 5,
    'USB-C': 5,
    Audifonos: 2,
    AUDÍFONOS: 2,
    'Protoboard 830': 17,
    'Memoria RAM 8GB': 6,
    raton: 3,
    lapicero: 50,
    tecnologia: 1,
  }))
    assert(
      (await items('q=' + encodeURIComponent(q))).some((p) => p.id === id),
      q,
    )
  pass('02', '10 variantes, alias y categoría')
  assert.equal((await items('suggest=1&q=hdm&size=5'))[0].id, 1)
  pass('03', 'hdm → #1')
  const filtered = await items(
    'q=hdmi&category=1&sub=Cables&brand=Altura&store=1&min=28&max=29&status=Disponible&km=4',
  )
  assert.equal(filtered[0].price, 2800)
  assert.equal(filtered[0].stores, 1)
  pass('04', '8 filtros → 1 comercio a 2800 céntimos')
  for (const sort of ['asc', 'desc', 'near', 'recent']) {
    const data = await items('sort=' + sort)
    assert.equal(data.length, 12)
    for (let i = 1; i < data.length; i++) {
      const a = data[i - 1],
        b = data[i]
      assert(
        sort === 'asc'
          ? a.price <= b.price
          : sort === 'desc'
            ? a.price >= b.price
            : sort === 'near'
              ? a.km <= b.km
              : a.latest >= b.latest,
      )
    }
  }
  pass('05', '12 filas en cada uno de cuatro órdenes')
  const detail = await get(visitor, 'products/1')
  assert.deepEqual(
    detail.offers.map((o) => o.cents),
    [2700, 2800, 3000],
  )
  assert.equal(detail.offers[0].status, 'Por confirmar')
  pass('06', '3 precios. Oferta vencida por confirmar')
  assert.equal(detail.images[0], '/demo/1.webp')
  pass('07', detail.name)
  await login(buyer, 'consumidor')
  for (const type of ['store_id', 'product_id']) await post(buyer, 'favorites', { type, key: 1, add: true })
  assert.equal((await get(buyer, 'init')).saved.length, 2)
  pass('08', '2 favoritos persistidos en cuenta')
  assert(detail.offers.every((o) => !o.whatsapp))
  pass('09', 'Ningún teléfono de salida')
  const q = 'inexistenteXYZ'
  assert.equal((await items('q=' + q)).length, 0)
  for (let i = 0; i < 2; i++) await post(visitor, 'search', { q })
  assert.equal((await db('SELECT qty FROM misses'))[0].qty, 2)
  await post(visitor, 'requests', { term: q })
  pass('10', '2 búsquedas y 1 solicitud')
  const who = { name: 'Prueba', ...credentials('qa'), role: 'comerciante' }
  await post(owner, 'auth/register', who)
  pass('11', 'Cuenta nueva')
  await post(owner, 'auth/login', who)
  await login(admin, 'admin')
  await login(other, 'comerciante')
  pass('12', 'Sesiones independientes')
  const s = {
    name: 'Prueba',
    address: 'Lugar QA',
    lat: -15.85,
    lng: -70,
    hours: '9 a 17',
    description: 'QA',
    sector: 'Bazar',
    phone: '000000000',
    email: who.email,
  }
  const sid = (await post(owner, 'business/store', s)).id
  await post(owner, 'business/store', { ...s, address: 'Otro' }, 409)
  pass('13', 'Local pendiente y segundo local denegado')
  const photo = (
    await owner
      .post('/api/business/upload')
      .set('x-cerca', '1')
      .attach('photo', 'public/demo/1.webp')
      .expect(200)
  ).body.url
  const product = {
    name: 'Artículo QA',
    category_id: 2,
    sub: 'QA',
    description: 'Ensayo',
    photos: [photo],
    cents: 155,
    store_id: sid,
    stock: 'Disponible',
  }
  const o = await post(owner, 'business/add', product)
  assert.equal((await items('q=articulo+qa')).length, 0)
  pass('14', 'Alta invisible antes de revisión')
  await update(owner, { id: o.id, cents: 230 })
  pass('15', 'Precio guardado')
  await update(owner, { id: o.id, stock: 'Agotado' })
  pass('16', 'Estado guardado')
  await visitor.get(photo).expect('Content-Type', /webp/).expect(200)
  pass('17', 'WebP enviado y leído')
  const saved = (await get(owner, 'business')).items[0]
  assert.equal(saved.cents, 230)
  assert.equal(saved.stock, 'Agotado')
  assert.equal((await db('SELECT * FROM offer_status_history WHERE offer_id=?', [o.id])).length, 3)
  pass('18', 'Relectura 230, agotado, 3 entradas de historial')
  for (let i = 1; i < 20; i++) await post(owner, 'business/add', { ...product, product_id: i })
  await post(owner, 'business/add', { ...product, product_id: 20 }, 409)
  await post(owner, 'business/import', { csv: 'x' }, 403)
  await post(
    owner,
    'business/edit',
    {
      changes: [
        { id: o.id, cents: 120 },
        { id: o.id, cents: 180 },
      ],
    },
    403,
  )
  pass('19', '21.ª publicación y funciones Pro bloqueadas')
  await update(other, { id: o.id, cents: 999 }, 403)
  await post(other, 'business/store', { ...s, id: sid }, 403)
  await post(other, 'business/product', { ...product, id: o.product_id }, 403)
  assert.equal((await get(owner, 'business')).items[0].cents, 230)
  pass('20', '403 en oferta, local y ficha de otro comercio')
  const stores = await get(admin, 'admin/stores?q=Pendiente')
  assert.equal(stores.items[0].id, sid)
  pass('21', 'Pendiente encontrado con filtro')
  const moderate = (t, data) => post(admin, 'admin/' + t, { ...data, reason: 'Prueba interna' })
  await moderate('stores', { id: sid, state: 'Aprobado' })
  assert.equal((await items('q=articulo+qa')).length, 1)
  pass('22', 'Local publicado')
  const cat = await moderate('categories', { name: 'Prueba' })
  await moderate('categories', { name: 'Prueba 2', id: cat.id })
  assert.equal((await get(admin, 'admin/categories?q=Prueba')).items[0].name, 'Prueba 2')
  pass('23', 'Categoría creada y renombrada')
  await moderate('plans', { id: 2, capacity: 152, cents: 1990, branches: 1, seats: 1 })
  await post(owner, 'business/plan', { plan_id: 3 })
  const pending = (await get(admin, 'admin/subscriptions?q=Pendiente')).items[0]
  await moderate('subscriptions', { id: pending.id, state: 'Activa' })
  assert.equal((await get(owner, 'business')).plan.capacity, 400)
  const batch = async (endpoint, source, filename, confirm = '', status = 200) => {
    let res = await owner
      .post('/api/business/' + endpoint)
      .set('x-cerca', '1')
      .field('store_id', String(sid))
      .field('confirm', confirm)
      .attach('file', source, filename)
    assert.equal(res.status, status, res.text.slice(0, 200))
    return res.body
  }
  const file = fs.readFileSync('public/plantilla.csv')
  const preview = await batch('preview', file, 'qa.csv')
  assert.deepEqual(preview.errors, [])
  await batch('import', file, 'qa.csv', preview.fingerprint)
  await batch('import', file, 'qa.csv', preview.fingerprint, 409)
  pass('24', 'Plan editado, Pro activado manualmente e importación CSV')
  await moderate('offers', { id: o.id, active: false })
  assert.equal((await items('q=articulo+qa')).length, 0)
  for (const key of ['users', 'products', 'offers', 'reports', 'requests', 'misses', 'plans', 'audit_logs'])
    await get(admin, 'admin/' + key)
  assert((await get(admin, 'admin/audit_logs')).items.length >= 6)
  pass('25', 'Oferta ocultada y auditoría leída')
  await get(visitor, 'admin/users', 401)
  await get(other, 'admin/users', 403)
  await get(buyer, 'business', 403)
  await visitor.post('/api/logout').send({}).expect(403)
  pass('26', '401 y 403. Rechazo sin cabecera CSRF')
  await post(owner, 'business/add', { ...product, cents: -2 }, 400)
  await get(visitor, 'products?min=oops', 400)
  await post(visitor, 'auth/register', { ...who, role: 'admin' }, 400)
  pass('27', 'Precio, filtro y rol rechazados')
  await owner
    .post('/api/business/upload')
    .set('x-cerca', '1')
    .attach('photo', Buffer.from('texto'), 'falso.jpg')
    .expect(400)
  pass('28', 'JPEG falso rechazado')
  await post(owner, 'business/collection', { ids: [o.id], collection: 'Ensayo' })
  await post(owner, 'business/member', { email: credentials('comerciante').email })
  await other
    .get('/api/business')
    .set('x-org', String((await get(owner, 'business')).mid))
    .expect(200)
  await post(owner, 'business/member', { remove: 1 })
  await other
    .get('/api/business')
    .set('x-org', String((await get(owner, 'business')).mid))
    .expect(403)
  pass('33', 'Colección guardada. Segundo miembro admitido y revocado')
  const { token, digest } = await import('../server/db.mjs')
  const secret = token()
  const user = (await get(buyer, 'init')).user
  await db('INSERT INTO resets(user_id,digest,expires) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 1 MINUTE)', [
    user.id,
    digest(secret),
  ])
  await post(buyer, 'auth/reset', { token: secret, password: token() })
  await post(buyer, 'auth/reset', { token: secret, password: token() }, 400)
  assert.equal((await get(buyer, 'init')).user, null)
  pass('34', 'Token local de un solo uso y sesión revocada')
  const mid = (await get(owner, 'business')).mid
  await db(
    "UPDATE subscriptions SET expires=UTC_TIMESTAMP()-INTERVAL 1 HOUR WHERE merchant_id=? AND state='Activa'",
    [mid],
  )
  const expired = await get(owner, 'business')
  assert.equal(expired.plan.id, 1)
  assert.equal(expired.items.filter((o) => o.in_plan).length, 20)
  assert.equal(expired.items.length, 21)
  assert.equal((await items('store=' + sid + '&q=ejemplo+prueba')).length, 0)
  pass('35', 'Al vencimiento permanecen 21 ofertas registradas y 20 dentro del plan')
  const write = (await import('write-excel-file/node')).default
  const xlsx = await write(
    [
      ['name', 'category_id', 'sub', 'description', 'stock', 'cents'],
      ['Organizador de cocina', 6, 'Hogar', 'Organizador metálico', 'Disponible', 920],
    ].map((r) => r.map((value) => ({ value }))),
  ).toBuffer()
  const overflow = expired.items.at(-1)
  await update(owner, { id: overflow.id, archive: true })
  await post(owner, 'business/archived', { id: overflow.id, action: 'restore' }, 409)
  pass('41', 'Restauración bloqueada al alcanzar el límite gratuito')
  await post(owner, 'business/plan', { plan_id: 3 })
  const pending2 = (await get(admin, 'admin/subscriptions?q=Pendiente')).items[0]
  await moderate('subscriptions', { id: pending2.id, state: 'Activa' })
  const xprev = await batch('preview', xlsx, 'qa.xlsx')
  assert.equal(xprev.rows.length, 1)
  assert.equal((await items('q=organizador+cocina')).length, 0)
  await batch('import', xlsx, 'qa.xlsx', 'incorrecto', 409)
  await batch('import', xlsx, 'qa.xlsx', xprev.fingerprint)
  assert.equal((await items('q=organizador+cocina'))[0].price, 920)
  await batch('preview', Buffer.from('a,b\n1,2'), 'qa.csv', '', 400)
  await batch('preview', Buffer.from('error'), 'qa.xlsx', '', 400)
  assert(
    (await batch('preview', Buffer.from('product_id,cents,stock\n2,-2,Agotado'), 'qa.csv')).errors.length,
  )
  pass('36', 'XLSX real, CSV, confirmación, columnas, duplicados y errores')
  await update(owner, { id: o.id, archive: true })
  await post(other, 'business/archived', { id: o.id, action: 'restore' }, 403)
  await post(owner, 'business/archived', { id: o.id, action: 'restore' })
  const restored = (await get(owner, 'business')).items.find((i) => i.id === o.id)
  assert.equal(restored.stock, 'Por confirmar')
  await update(owner, { id: o.id, archive: true })
  await post(owner, 'business/archived', { id: o.id, action: 'remove' })
  await post(owner, 'business/archived', { id: o.id, action: 'restore' }, 404)
  pass('37', 'Archivo, restauración, propiedad y baja lógica')
  const examples = [
    'Cabel HDMI',
    'Cable hdmi',
    'Hdmi 5m',
    'Audifonos',
    'Audífonos',
    'Audifono bluetooth',
    'USB tipo C',
    'Usb-c',
    'Protoboard',
    'Organizador de cocina',
    'Altura H5',
    'RAM 8 gigas',
  ]
  const cases = []
  for (const term of examples) {
    const start = performance.now()
    const response = await get(visitor, 'products?q=' + encodeURIComponent(term))
    cases.push({
      term,
      first: response.items[0]?.name || null,
      suggestion: response.suggestion || null,
      ms: +(performance.now() - start).toFixed(2),
    })
    if (term === 'Cabel HDMI') {
      assert.equal(response.suggestion, 'cable hdmi')
      assert.equal(response.total, 0)
    } else assert(response.items.length, term)
  }
  fs.writeFileSync('.runtime/results/busquedas.json', JSON.stringify(cases, null, 2))
  pass('38', '12 consultas medidas, corrección explícita y modelo')
  await post(owner, 'business/store', { ...s, id: sid, lat: -15.8312, lng: -70.012 })
  const changed = (await get(owner, 'business')).stores[0]
  assert.equal(changed.lat, -15.8312)
  assert.equal(changed.state, 'Pendiente')
  await post(owner, 'business/store', { ...s, id: sid, lat: 130 }, 400)
  const refs = await get(visitor, 'nearby?category=1&status=Disponible&km=1')
  assert(refs.length && refs.every((r) => r.km <= 1 && r.available))
  pass('39', 'Cambio de coordenadas, revalidación y radio')
  const recovery = agent()
  await post(recovery, 'auth/recover', { email: credentials('consumidor').email })
  const eml = fs.readFileSync('.runtime/test/recuperacion.eml', 'utf8')
  const payload = eml.split(/\r?\n\r?\n/).at(-1)
  const link = eml.includes('base64')
    ? Buffer.from(payload, 'base64').toString()
    : payload.replace(/=\r?\n/g, '')
  const recoveryToken = link.match(/#([a-f0-9]{64})/)?.[1]
  assert(recoveryToken)
  const fresh = token()
  await post(recovery, 'auth/reset', { token: recoveryToken, password: fresh })
  await post(recovery, 'auth/login', { email: credentials('consumidor').email, password: fresh })
  await post(recovery, 'logout', {})
  assert.equal((await get(recovery, 'init')).user, null)
  pass('40', 'Correo local, enlace, nueva clave, inicio y cierre')
  const bazar = agent()
  await login(bazar, 'tienda6')
  for (const [a, pid, store, cents] of [
    [other, 1, 1, 3100],
    [bazar, 33, 6, 175],
  ]) {
    const row = (await get(a, 'business')).items.find((o) => o.product_id === pid)
    await update(a, { id: row.id, cents, stock: 'Agotado' })
  }
  child = await serve()
  const verify = async () => {
    for (const [pid, store, cents] of [
      [1, 1, 3100],
      [33, 6, 175],
    ]) {
      const r = await fetch('http://127.0.0.1:4181/api/products/' + pid)
      const offer = (await r.json()).offers.find((o) => o.id === store)
      assert.equal(offer.cents, cents)
      assert.equal(offer.status, 'Agotado')
    }
  }
  await verify()
  await stop(child)
  child = await serve()
  await verify()
  pass('30', 'Dos procesos Node consecutivos leyeron HDMI S/31 y esponja S/1.75 agotados')
  await moderate('plans', { id: 2, capacity: 150, cents: 1990, branches: 1, seats: 1 })
  const basic = owner
  await post(owner, 'business/plan', { plan_id: 2 })
  const requestBasic = (await get(admin, 'admin/subscriptions?q=Pendiente')).items[0]
  await moderate('subscriptions', { id: requestBasic.id, state: 'Activa' })
  const plans = await db('SELECT cents,capacity,branches,seats FROM plans ORDER BY id')
  assert.deepEqual(
    plans.map((r) => [r.cents, r.capacity, r.branches, r.seats]),
    [
      [0, 20, 1, 1],
      [1990, 150, 1, 1],
      [3990, 400, 2, 2],
    ],
  )
  await post(basic, 'business/store', s, 409)
  await post(basic, 'business/member', { email: credentials('tienda3').email }, 403)
  await post(basic, 'business/preview', {}, 403)
  await post(other, 'business/store', s)
  await post(other, 'business/store', { ...s, address: 'Tercera' }, 409)
  await post(other, 'business/member', { email: credentials('tienda3').email })
  await post(other, 'business/member', { email: credentials('tienda4').email }, 400)
  pass('52', 'Tarifas, límites de sucursales y gestores. Básico sin importación')
  for (const [account, capacity] of [
    [basic, 150],
    [other, 400],
  ]) {
    const initial = await get(account, 'business')
    const store_id = initial.stores[0].id
    assert.equal(initial.plan.capacity, capacity)
    const extra = capacity - initial.used - 1
    const rows = Array.from({ length: extra }, (_, i) => [
      initial.mid,
      'Ensayo ' + capacity + ' ' + i,
      1,
      'QA',
      'QA',
      'QA',
      'QA',
    ])
    const first = await db(
      'INSERT INTO products(creator,name,category_id,sub,description,normalized,terms) VALUES ?',
      [rows],
    )
    await db('INSERT INTO offers(store_id,product_id,cents,stock,checked_at) VALUES ?', [
      rows.map((_, i) => [store_id, first.insertId + i, 100, 'Disponible', new Date()]),
    ])
    await post(account, 'business/add', { ...product, photos: [], store_id, name: 'Último permitido' })
    await post(
      account,
      'business/add',
      { ...product, photos: [], store_id, name: 'Supera la capacidad' },
      409,
    )
    assert.equal((await get(account, 'business')).used, capacity)
  }
  pass('53', 'Alta hasta 150 y 400. Rechazo HTTP 409 de las altas 151 y 401')
  fs.writeFileSync('.runtime/results/api.json', JSON.stringify(results, null, 2))
} finally {
  if (child?.exitCode === null && !child.killed) await stop(child)
  await close()
}
