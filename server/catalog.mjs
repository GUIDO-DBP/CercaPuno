import { details, definitions, families } from './technical.mjs'
import { spelling, variants } from './spelling.mjs'
import { z } from 'zod'
import { db, tx, str, id, norm, fail, effective, demo, stale } from './db.mjs'
const live =
  " FROM offers o JOIN allowed_offers ao ON ao.id=o.id JOIN stores s ON o.store_id=s.id JOIN merchants m ON m.id=s.merchant_id JOIN users u ON u.id=m.owner JOIN products p ON o.product_id=p.id JOIN categories c ON c.id=p.category_id WHERE s.state='Aprobado' AND u.active=1 AND o.active=1 AND p.active=1 AND o.archived=0 "
const publicStore =
  's.id,s.name,s.address,s.description,s.hours,s.sector,s.lat,s.lng,s.photos,s.phone,s.whatsapp,s.updated_at'
const number = z.coerce.number().min(0).max(1000000).optional()
const params = z.object({
  q: z.string().trim().max(100).default(''),
  collection: str(60).optional(),
  category: id.optional(),
  family: id.optional(),
  store: id.optional(),
  sub: str().optional(),
  brand: str().optional(),
  min: number,
  max: number,
  km: number,
  status: str().optional(),
  sort: z.enum(['relevance', 'asc', 'desc', 'near', 'recent', 'featured']).default('relevance'),
  page: id.default(1),
  size: id.max(40).default(12),
  lat: z.coerce.number().min(-90).max(90).default(-15.8402),
  lng: z.coerce.number().min(-180).max(180).default(-70.0219),
  suggest: z.literal('1').optional(),
  saved: z
    .string()
    .regex(/^\d+(,\d+){0,199}$/)
    .optional(),
})
const distance = ({ lat, lng }) =>
  `6371*2*ASIN(SQRT(LEAST(1, POW(SIN(RADIANS(s.lat-${lat})/2),2)+COS(RADIANS(${lat}))*COS(RADIANS(s.lat))*POW(SIN(RADIANS(s.lng-${lng})/2),2))))`
const cover = '(SELECT url FROM product_images WHERE product_id=p.id ORDER BY id LIMIT 1)'
const safeTerm = (v) => !/@|\d(?:[ -]?\d){6}|https?:/i.test(v)
export async function search(input) {
  const f = params.parse(input),
    q = norm(f.q),
    args = [q, '%' + q + '%', '%' + q + '%']
  const where = []
  const measured = [
    [/^ddr[345]$/, ['ddr']],
    [/^(so)?dimm$/, ['modulo']],
    [/^\d+pct$/, ['formato']],
    [/^\d+(decimal\d+)?gb$/, ['gb', 'ram']],
    [/^\d+(decimal\d+)?w$/, ['potencia']],
    [/^\d+(decimal\d+)?m$/, ['longitud', 'alcance']],
    [/^\d+(decimal\d+)?l$/, ['litros']],
    [/^\d+hojas$/, ['hojas']],
    [/^\d+mhz$/, ['mhz']],
    [/^\d+hz$/, ['hz']],
    [/^\d+k$/, ['resolucion']],
  ]
  const terms = q.replace(
    /\b(sin )?(microfono|retroiluminacion|cancelacion(?: ruido)?|plegable)\b/g,
    (_, negative, name) => {
      const code =
        { microfono: 'microfono', retroiluminacion: 'luz', plegable: 'plegable' }[name] || 'cancelacion'
      where.push(
        'EXISTS (SELECT 1 FROM product_values v JOIN attributes d ON d.id=v.attribute_id WHERE v.product_id=p.id AND d.code=? AND v.bool_value=?)',
      )
      args.push(code, negative ? 0 : 1)
      return ''
    },
  )
  for (const word of new Set(terms.split(' ').filter(Boolean))) {
    // Conservar prefijos de texto, pero no confundir 8 GB con 128 GB ni DIMM con SO-DIMM.
    const relevant = measured.find(([re]) => re.test(word))
    if (relevant) {
      where.push(
        `(EXISTS (SELECT 1 FROM product_values v JOIN attributes d ON d.id=v.attribute_id WHERE v.product_id=p.id AND d.code IN (?) AND v.normalized=?) OR (NOT EXISTS (SELECT 1 FROM product_profiles pf JOIN attributes d ON d.family_id=pf.family_id WHERE pf.product_id=p.id AND d.code IN (?)) AND (CONCAT(' ',p.terms,' ') LIKE ? OR EXISTS(SELECT 1 FROM product_values v WHERE v.product_id=p.id AND v.normalized=?))))`,
      )
      args.push(relevant[1], word, relevant[1], '% ' + word + ' %', word)
      continue
    }
    const exact = /\d/.test(word) || ['dimm', 'sodimm', 'usbc'].includes(word)
    const parts = []
    for (const w of variants(word)) {
      const pattern = exact ? '% ' + w + ' %' : '%' + w + '%'
      parts.push(
        "(CONCAT(' ',p.terms,' ',c.name,' ') LIKE ? OR EXISTS(SELECT 1 FROM product_values pv WHERE pv.product_id=p.id AND (pv.normalized=? OR pv.numeric_value=? OR CONCAT(' ',pv.normalized,' ') LIKE ?)))",
      )
      args.push(pattern, w, /^\d+$/.test(w) ? Number(w) : null, pattern)
    }
    where.push('(' + parts.join(' OR ') + ')')
  }
  if (f.family) {
    where.push('EXISTS(SELECT 1 FROM product_profiles pf WHERE pf.product_id=p.id AND pf.family_id=?)')
    args.push(f.family)
  }
  for (const [key, value] of Object.entries(input)) {
    if (!key.startsWith('attr_')) continue
    if (!/^attr_\d+$/.test(key) || !f.family) fail('Selecciona el tipo para aplicar características.')
    where.push(
      'EXISTS(SELECT 1 FROM product_values pv WHERE pv.product_id=p.id AND pv.family_id=? AND pv.attribute_id=? AND pv.normalized=?)',
    )
    args.push(f.family, id.parse(key.slice(5)), str(220).parse(value))
  }
  if (f.q && !q) where.push('0')
  for (const [field, val] of [
    ['o.collection=', f.collection],
    ['p.category_id=', f.category],
    ['s.id=', f.store],
    ['p.sub=', f.sub],
    ['p.brand=', f.brand],
    ['o.cents>=', f.min === undefined ? undefined : Math.round(f.min * 100)],
    ['o.cents<=', f.max === undefined ? undefined : Math.round(f.max * 100)],
    [effective + '=', f.status],
    [distance(f) + '<=', f.km],
    ['p.id IN ', f.saved?.split(',').map(Number)],
  ]) {
    if (val !== undefined) {
      where.push(field + (Array.isArray(val) ? '(?)' : '?'))
      args.push(val)
    }
  }
  const order = {
    relevance: 'score DESC,available DESC,latest DESC',
    asc: 'price IS NULL,price',
    desc: 'price DESC',
    near: 'km',
    recent: 'latest DESC',
    featured: 'featured DESC',
  }[f.sort]
  const sql = `SELECT p.id,p.name,p.brand,p.model,p.featured,c.name category,${cover} picture,
 CASE WHEN p.normalized=? THEN 4 WHEN p.normalized LIKE ? THEN 3 WHEN p.terms LIKE ? THEN 2 ELSE 1 END score,
 MIN(IF(o.stock='Agotado',NULL,o.cents)) price,COUNT(*) stores,SUM(${effective}='Disponible') available,MIN(${distance(f)}) km,MAX(o.checked_at) latest,COUNT(*) OVER() total
 ${live} ${where.length ? ' AND ' + where.join(' AND ') : ''}
 GROUP BY p.id,p.name,p.brand,p.model,p.featured,c.name,p.normalized,p.terms ORDER BY ${order},p.id LIMIT ? OFFSET ?`
  const items = await db(sql, [...args, f.size, (f.page - 1) * f.size])
  if (items.length === 1 && items[0].total === 1 && !f.suggest && f.size > 1 && !f.saved) {
    const offers = await db(
      `SELECT s.id,s.name,o.cents,o.checked_at,${effective} status,${distance(f)} km ${live} AND p.id=? ${where.length ? ' AND ' + where.join(' AND ') : ''} ORDER BY status='Agotado',o.cents LIMIT 8`,
      [items[0].id, ...args.slice(3)],
    )
    return { items, total: 1, offers }
  }
  const alt = !items.length && f.page === 1 && spelling(q)
  const suggestion = alt && (await search({ q: alt, size: 1, suggest: '1' })).total ? alt : null
  return { items, total: items[0]?.total || 0, suggestion }
}
export function catalog(get, post) {
  get('/init', async (r) => {
    const [categories, plans, stores, facets] = await Promise.all([
      db('SELECT * FROM categories ORDER BY id'),
      db('SELECT * FROM plans ORDER BY level_no'),
      db(
        `SELECT ${publicStore},IF(EXISTS(SELECT 1 FROM subscriptions b JOIN plans l ON b.plan_id=l.id WHERE b.merchant_id=m.id AND b.state='Activa' AND (b.expires IS NULL OR b.expires>UTC_TIMESTAMP()) AND l.level_no>0),s.promo,NULL) promo FROM stores s JOIN allowed_stores als ON als.id=s.id JOIN merchants m ON m.id=s.merchant_id JOIN users u ON u.id=m.owner WHERE u.active=1 AND s.state='Aprobado' ORDER BY s.id`,
      ),
      db('SELECT DISTINCT p.category_id,p.sub,p.brand' + live),
    ])
    return {
      orgs:
        r.user?.role === 'comerciante'
          ? await db(
              'SELECT b.merchant_id id,u.name FROM members b JOIN merchants m ON m.id=b.merchant_id JOIN users u ON u.id=m.owner WHERE b.user_id=? ORDER BY m.owner=? DESC',
              [r.user.id, r.user.id],
            )
          : [],
      demo,
      stale,
      categories,
      plans,
      stores,
      facets,
      user: r.user || null,
      saved: r.user ? await db('SELECT store_id,product_id FROM favorites WHERE user_id=?', [r.user.id]) : [],
      recent: r.user
        ? await db('SELECT term FROM search_history WHERE user_id=? ORDER BY updated_at DESC LIMIT 8', [
            r.user.id,
          ])
        : [],
    }
  })
  get('/collections/:id', async (r) =>
    db(
      "SELECT DISTINCT o.collection name FROM offers o JOIN stores s ON o.store_id=s.id JOIN subscriptions b ON b.merchant_id=s.merchant_id JOIN plans l ON l.id=b.plan_id WHERE b.state='Activa' AND l.level_no>0 AND (b.expires IS NULL OR b.expires>UTC_TIMESTAMP()) AND s.state='Aprobado' AND o.collection<>'' AND o.archived=0 AND o.active=1 AND s.id=? ORDER BY name",
      [id.parse(r.params.id)],
    ),
  )
  get('/nearby', async (r) => {
    const f = params.parse(r.query)
    const args = [],
      conditions = []
    for (const [field, val] of [
      ['c.id=', f.category],
      [effective + '=', f.status],
      [distance(f) + '<=', f.km],
    ]) {
      if (val !== undefined) {
        conditions.push(field + '?')
        args.push(val)
      }
    }
    const rows = await db(
      `SELECT s.id,MIN(${distance(f)}) km,COUNT(*) listings,GROUP_CONCAT(DISTINCT c.name ORDER BY c.name SEPARATOR ' · ') categories,SUM(${effective}='Disponible') available ${live} ${conditions.length ? ' AND ' + conditions.join(' AND ') : ''} GROUP BY s.id ORDER BY km,s.id`,
      args,
    )
    if (!f.category && !f.status) {
      const empty = await db(
        `SELECT s.id,${distance(f)} km,0 listings,'' categories,0 available FROM stores s JOIN allowed_stores l ON l.id=s.id JOIN merchants m ON s.merchant_id=m.id JOIN users u ON m.owner=u.id WHERE u.active=1 AND s.state='Aprobado'`,
      )
      for (const s of empty) if (!rows.some((o) => o.id === s.id) && s.km <= (f.km ?? Infinity)) rows.push(s)
    }
    return rows.sort((a, b) => a.km - b.km)
  })
  get('/products', (r) => search(r.query))
  post('/search', async (r) => {
    const f = params.parse(r.body),
      term = norm(f.q).slice(0, 100)
    if (!term || !safeTerm(f.q)) return
    if (r.user?.history)
      await db(
        'INSERT INTO search_history(user_id,term) VALUES (?,?) ON DUPLICATE KEY UPDATE updated_at=UTC_TIMESTAMP()',
        [r.user.id, term],
      )
    if (!(await search({ q: f.q, size: 1 })).total)
      await db('INSERT INTO misses(term) VALUES (?) ON DUPLICATE KEY UPDATE qty=qty+1', [term])
  })
  post('/requests', async (r) => {
    const term = str().parse(r.body.term)
    if (!safeTerm(term) || !norm(term)) fail('Escribe solo el producto, sin datos personales.')
    await db('INSERT INTO requests(term) VALUES (?) ON DUPLICATE KEY UPDATE qty=qty+1', [
      norm(term).slice(0, 100),
    ])
  })
  async function productDetail(r) {
    const pid = id.parse(r.params.id),
      f = params.parse(r.query)
    const offers = await db(
      `SELECT ${publicStore},o.id offer_id,o.cents,${effective} status,o.checked_at,${distance(f)} km ${live} AND p.id=? ORDER BY status='Agotado',o.cents`,
      [pid],
    )
    if (!offers.length) fail('Artículo sin publicaciones activas', 404)
    const [product] = await db(
      'SELECT p.*,c.name category FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=?',
      [pid],
    )
    return {
      ...product,
      ...(await details(db, pid)),
      offers,
      images: (
        await db('SELECT url FROM product_images WHERE product_id=? GROUP BY url ORDER BY MIN(id)', [pid])
      ).map((i) => i.url),
    }
  }
  get('/products/:id', productDetail)
  get('/families', () => families())
  get('/families/:id', (r) => definitions(db, id.parse(r.params.id)))
  get('/spec-filters', async (r) => {
    const f = params.parse(r.query)
    const conditions = [],
      args = []
    for (const [k, v] of [
      ['p.category_id', f.category],
      ['p.sub', f.sub],
      ['s.id', f.store],
    ]) {
      if (v) {
        conditions.push(k + '=?')
        args.push(v)
      }
    }
    const source = live + (conditions.length ? ' AND ' + conditions.join(' AND ') : '')
    const types = await db(
      'SELECT DISTINCT f.id,f.name,f.category_id FROM families f JOIN product_profiles pf ON pf.family_id=f.id WHERE pf.product_id IN (SELECT p.id' +
        source +
        ') ORDER BY f.name',
      args,
    )
    const filters = []
    if (types.some((t) => t.id === f.family)) {
      const options = await db(
        `SELECT DISTINCT d.id,d.label,d.unit,v.normalized,v.display_value FROM product_values v JOIN attributes d ON d.id=v.attribute_id WHERE v.family_id=? AND d.code NOT IN ('uso','incluye','compatible') AND v.product_id IN (SELECT p.id${source}) ORDER BY d.id,v.display_value`,
        [f.family, ...args],
      )
      for (const row of options) {
        let group = filters.find((g) => g.id === row.id)
        if (!group) filters.push((group = { id: row.id, label: row.label, options: [] }))
        group.options.push({ id: row.normalized, name: (row.display_value + ' ' + row.unit).trim() })
      }
    }
    return { types, filters }
  })
  get('/similar/:id', async (r) => {
    const pid = id.parse(r.params.id)
    return db(
      `SELECT DISTINCT p.id,p.name,p.brand,p.model ${live} AND p.id<>? AND p.id IN
    (SELECT x.product_id FROM product_profiles x JOIN families a ON a.id=x.family_id JOIN families b ON (b.id=a.id OR (b.name=a.name AND b.name='Audífonos' AND a.category_id IN (1,3) AND b.category_id IN (1,3))) JOIN product_profiles y ON y.family_id=b.id WHERE y.product_id=?) ORDER BY p.name`,
      [pid, pid],
    )
  })
  get('/technical', async (r) => {
    const keys = z
      .string()
      .regex(/^\d+(,\d+){1,3}$/)
      .parse(r.query.ids)
      .split(',')
      .map((v) => id.parse(v))
    if (new Set(keys).size !== keys.length) fail('Selecciona productos diferentes.')
    const rows = await Promise.all(keys.map((id) => productDetail({ params: { id }, query: r.query })))
    if (
      !rows[0].family ||
      rows.some(
        (p) =>
          p.family_id !== rows[0].family_id &&
          !(
            p.family === 'Audífonos' &&
            rows[0].family === p.family &&
            [1, 3].includes(p.category_id) &&
            [1, 3].includes(rows[0].category_id)
          ),
      )
    )
      fail('Selecciona artículos del mismo tipo.')
    return rows
  })
  get('/saved', async (r) => {
    const ids = z
      .string()
      .regex(/^\d+(,\d+){0,199}$/)
      .parse(r.query.ids)
    return (await search({ saved: ids, size: 40, page: r.query.page })).items
  })
  post('/reports', (r) =>
    db('INSERT INTO reports(offer_id,reason) VALUES (?,?)', [
      id.parse(r.body.id),
      str(300).parse(r.body.reason),
    ]).then(() => null),
  )
  post('/events', async (r) => {
    const { kind, store, product } = z
      .object({
        kind: z.enum(['comercio', 'producto', 'contacto']),
        store: id.optional(),
        product: id.optional(),
      })
      .parse(r.body)
    if (kind === 'comercio' && store)
      await db(
        "INSERT INTO events(store_id,kind) SELECT id,'comercio' FROM stores WHERE state='Aprobado' AND id=?",
        [store],
      )
    else if (product && kind === 'producto')
      await db(
        "INSERT INTO events(store_id,product_id,kind) SELECT s.id,p.id,'producto'" + live + ' AND p.id=?',
        [product],
      )
    else if (kind === 'contacto' && !demo && store && product)
      await db(
        "INSERT INTO events(store_id,product_id,kind) SELECT s.id,p.id,'contacto'" +
          live +
          " AND p.id=? AND s.id=? AND s.whatsapp<>''",
        [product, store],
      )
  })
  get('/media/:id', async (r, res) => {
    const [photo] = await db('SELECT content FROM media WHERE id=?', [id.parse(r.params.id)])
    if (!photo) fail('Imagen no encontrada', 404)
    res.type('webp').send(photo.content)
  })
}
