import {
  fields,
  checkProfile,
  writeProfile,
  parseJSON,
  snapshot,
  history,
  revise,
  identity,
} from './technical.mjs'
import { db, tx, fail, str, optional, id, norm, email, effective, demo } from './db.mjs'
import { z } from 'zod'
import sharp from 'sharp'
import multer from 'multer'
import { inspect, template } from './imports.mjs'
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
})
const photos = z
  .array(z.string().regex(/^\/api\/media\/\d+$/))
  .max(5)
  .default([])
const storeSchema = z.object({
  id: id.optional(),
  name: str(),
  sector: str(),
  address: str(180),
  lat: z.union([z.number(), str(22)]).pipe(z.coerce.number().min(-85).max(85)),
  lng: z.union([z.number(), str(22)]).pipe(z.coerce.number().min(-180).max(180)),
  hours: str(150),
  description: str(1200),
  phone: z.string().regex(/^\+?[0-9 ]{7,20}$/),
  whatsapp: z
    .string()
    .regex(/^519\d{8}$|^$/)
    .default(''),
  email,
  photos,
  promo: optional(180),
})
const money = z.coerce.number().int().min(1).max(99999999),
  stock = z.enum(['Disponible', 'Por confirmar', 'Agotado'])
const offer = z.object({ store_id: id, product_id: id.optional(), cents: money, stock })
export const product = z.object({
  ...fields,
  name: str(140),
  sub: str(),
  brand: optional(),
  model: optional(),
  description: str(2000),
  specs: optional(1000),
  category_id: id,
  photos,
})
async function account(q, uid, org) {
  const [m] = await q(
    'SELECT m.*,u.active FROM merchants m JOIN members b ON b.merchant_id=m.id JOIN users u ON u.id=m.owner WHERE b.user_id=? AND (m.id=? OR (?=0 AND m.owner=?)) FOR UPDATE',
    [uid, org ? id.parse(org) : 0, org ? 1 : 0, uid],
  )
  if (!m?.active) fail('Organización no disponible.', 403)
  const [sub] = await q(
    "SELECT * FROM subscriptions WHERE merchant_id=? AND state='Activa' AND (expires IS NULL OR expires>UTC_TIMESTAMP()) ORDER BY id DESC LIMIT 1",
    [m.id],
  )
  const [plan] = await q('SELECT * FROM plans WHERE id=?', [sub?.plan_id || 1])
  if (m.owner !== uid && plan.seats < 2) fail('Acceso de equipo vencido.', 403)
  const stores = await q('SELECT * FROM stores WHERE merchant_id=? ORDER BY id', [m.id])
  const [{ used }] = await q(
    'SELECT COUNT(*) used FROM offers o JOIN stores s ON o.store_id=s.id WHERE s.merchant_id=? AND o.archived=0',
    [m.id],
  )
  return { mid: m.id, owner: m.owner, stores, plan, sub, used }
}
function own(a, sid) {
  if (!a.stores.some((s) => s.id === sid)) fail('Establecimiento ajeno.', 403)
}
async function validateImages(q, mid, list) {
  if (!list.length) return
  const [count] = await q(
    'SELECT COUNT(DISTINCT SHA2(content,256)) n FROM media WHERE merchant_id=? AND id IN (?)',
    [mid, list.map((url) => url.split('/').pop())],
  )
  if (count.n !== list.length) fail('Usa fotos propias y distintas para cada vista.', 403)
  for (const url of list)
    if (!(await q('SELECT id FROM media WHERE id=? AND merchant_id=?', [url.split('/').pop(), mid])).length)
      fail('Foto no autorizada', 403)
}
async function log(q, oid, uid) {
  await q(
    'INSERT INTO offer_status_history(offer_id,user_id,cents,stock) SELECT id,?,cents,stock FROM offers WHERE id=?',
    [uid, oid],
  )
}
async function create(q, a, data, uid) {
  const o = offer.parse(data)
  own(a, o.store_id)
  if (
    data.draft_id &&
    !(
      await q('SELECT id FROM product_drafts WHERE id=? AND merchant_id=? FOR UPDATE', [
        id.parse(data.draft_id),
        a.mid,
      ])
    ).length
  )
    fail('Borrador ajeno o ya publicado.', 403)
  if (a.used >= a.plan.capacity) fail('Alcanzaste el límite de publicaciones del plan.', 409)
  if (o.product_id) {
    if (data.family_id || Object.keys(data.attributes || {}).length)
      fail('Vincula solo la oferta. Las correcciones se revisan por separado.')
    if (!(await q('SELECT id FROM products WHERE id=? AND active=1 FOR UPDATE', [o.product_id])).length)
      fail('Producto no disponible.')
  } else {
    const full = product.parse(data),
      profile = await checkProfile(q, full)
    const { photos, family_id, attributes, ...p } = full
    await validateImages(q, a.mid, photos)
    o.product_id = (
      await q('INSERT INTO products SET ?', [
        {
          ...p,
          creator: a.mid,
          normalized: norm(p.name),
          terms: norm([p.name, p.brand, p.model, p.sub, p.specs].join(' ')),
        },
      ])
    ).insertId
    await writeProfile(q, o.product_id, profile)
    for (const url of photos) await q('INSERT INTO product_images SET ?', [{ product_id: o.product_id, url }])
  }
  const { insertId } = await q('INSERT INTO offers SET ?,checked_at=UTC_TIMESTAMP()', [o])
  await log(q, insertId, uid)
  if (data.draft_id)
    await q('DELETE FROM product_drafts WHERE id=? AND merchant_id=?', [id.parse(data.draft_id), a.mid])
  a.used++
  return { id: insertId, product_id: o.product_id }
}
export function business(get, post) {
  const write = (path, fn, ...middleware) =>
    post(
      '/business/' + path,
      (r) => tx(async (q) => fn(q, await account(q, r.user.id, r.get('x-org')), r.body, r.user.id, r)),
      'comerciante',
      ...middleware,
    )
  get(
    '/business',
    (r) =>
      tx(async (q) => {
        const a = await account(q, r.user.id, r.get('x-org')),
          args = [a.mid]
        const items = await q(
          `SELECT o.*,EXISTS(SELECT 1 FROM allowed_offers ao WHERE ao.id=o.id) in_plan,${effective} status,p.name,p.brand,p.model,p.sub,p.specs,p.category_id,p.description,p.creator,EXISTS(SELECT 1 FROM offers other JOIN stores os ON os.id=other.store_id WHERE other.product_id=p.id AND os.merchant_id<>s.merchant_id) shared,p.active product_active,(SELECT GROUP_CONCAT(url ORDER BY id) FROM product_images WHERE product_id=p.id) photos FROM offers o JOIN stores s ON o.store_id=s.id JOIN products p ON p.id=o.product_id WHERE s.merchant_id=? AND o.archived=0 ORDER BY o.id`,
          args,
        )
        const archived = await q(
          'SELECT o.*,p.name FROM offers o JOIN products p ON p.id=o.product_id JOIN stores s ON s.id=o.store_id WHERE s.merchant_id=? AND o.archived=1 AND o.removed_at IS NULL ORDER BY o.updated_at DESC',
          args,
        )
        const subscriptions = await q(
          'SELECT b.*,p.name FROM subscriptions b JOIN plans p ON b.plan_id=p.id WHERE b.merchant_id=? ORDER BY b.id DESC LIMIT 12',
          args,
        )
        const members = await q(
          'SELECT u.id,u.name FROM members b JOIN users u ON u.id=b.user_id WHERE b.merchant_id=?',
          args,
        )
        const from = ' FROM events e JOIN stores s ON s.id=e.store_id WHERE s.merchant_id=?'
        const stats = a.plan.level_no
          ? await q('SELECT kind,COUNT(*) n' + from + ' GROUP BY kind', args)
          : null
        const daily =
          a.plan.level_no >= 2
            ? await q(
                "SELECT DATE_FORMAT(e.created_at - INTERVAL 5 HOUR,'%Y-%m-%d') day_label,kind,COUNT(*) n" +
                  from +
                  ' GROUP BY day_label,kind ORDER BY day_label DESC LIMIT 60',
                args,
              )
            : []
        const top =
          a.plan.level_no >= 2
            ? await q(
                "SELECT p.name,COUNT(*) n FROM events e JOIN stores s ON s.id=e.store_id JOIN products p ON p.id=e.product_id WHERE s.merchant_id=? AND kind='producto' GROUP BY p.id,p.name ORDER BY n DESC LIMIT 10",
                args,
              )
            : []
        const drafts = (
          await q('SELECT id,payload FROM product_drafts WHERE merchant_id=? ORDER BY updated_at DESC', [
            a.mid,
          ])
        ).map((d) => ({ id: d.id, body: parseJSON(d.payload) }))
        const profiles = await q(
          'SELECT DISTINCT pf.product_id,pf.family_id,d.code,v.display_value FROM product_profiles pf JOIN offers o ON o.product_id=pf.product_id JOIN stores s ON s.id=o.store_id LEFT JOIN product_values v ON v.product_id=pf.product_id LEFT JOIN attributes d ON d.id=v.attribute_id WHERE s.merchant_id=?',
          [a.mid],
        )
        for (const item of items) {
          const rows = profiles.filter((v) => v.product_id === item.product_id)
          item.family_id = rows[0]?.family_id
          item.attributes = Object.fromEntries(
            rows.filter((v) => v.code).map((v) => [v.code, v.display_value]),
          )
        }
        return { ...a, drafts, items, archived, subscriptions, members, stats, daily, top }
      }),
    'comerciante',
  )
  write(
    'upload',
    async (q, a, b, uid, r) => {
      if (!r.file || !['image/jpeg', 'image/png', 'image/webp'].includes(r.file.mimetype))
        fail('Usa JPG, PNG o WebP de hasta 5 MB.')
      let content
      try {
        const img = sharp(r.file.buffer, { limitInputPixels: 24000000 })
        if ('image/' + (await img.metadata()).format !== r.file.mimetype) throw Error()
        content = await img
          .rotate()
          .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer()
      } catch {
        fail('No se pudo validar la imagen.')
      }
      const { insertId } = await q('INSERT INTO media SET ?', [{ merchant_id: a.mid, content }])
      return { url: '/api/media/' + insertId }
    },
    upload.single('photo'),
  )
  write('store', async (q, a, b) => {
    const { id: sid, ...s } = storeSchema.parse(b)
    if (s.promo && !a.plan.level_no) fail('Promociones desde Básico.', 403)
    if (s.whatsapp && b.authorized !== true) fail('Autoriza el uso de WhatsApp.')
    if (demo) s.whatsapp = ''
    await validateImages(q, a.mid, s.photos)
    s.photos = JSON.stringify(s.photos)
    if (sid) {
      own(a, sid)
      const old = a.stores.find((x) => x.id === sid)
      if (old.state === 'Suspendido') fail('Registro suspendido', 403)
      if (
        old.state === 'Rechazado' ||
        ['name', 'address', 'lat', 'lng', 'whatsapp'].some((k) => old[k] !== s[k])
      )
        s.state = 'Pendiente'
      await q('UPDATE stores SET ? WHERE id=?', [s, sid])
      return { id: sid }
    }
    if (a.stores.length >= a.plan.branches) fail('Límite de locales del plan.', 409)
    return { id: (await q('INSERT INTO stores SET ?', [{ ...s, merchant_id: a.mid }])).insertId }
  })
  write('draft', async (q, a, b) => {
    const body = product
      .partial()
      .extend({
        price: optional(20),
        store_id: id.optional(),
        stock: stock.optional(),
        name: optional(140),
        description: optional(2000),
        sub: optional(),
      })
      .parse(b)
    await validateImages(q, a.mid, body.photos || [])
    if (body.store_id) own(a, body.store_id)
    const payload = JSON.stringify(body)
    if (b.draft_id) {
      const key = id.parse(b.draft_id)
      if (
        !(await q('SELECT id FROM product_drafts WHERE id=? AND merchant_id=? FOR UPDATE', [key, a.mid]))
          .length
      )
        fail('Borrador ajeno.', 403)
      await q('UPDATE product_drafts SET payload=? WHERE id=?', [payload, key])
      return { id: key }
    }
    return { id: (await q('INSERT INTO product_drafts SET ?', [{ merchant_id: a.mid, payload }])).insertId }
  })
  write('correct', async (q, a, b, uid) => {
    const pid = id.parse(b.id)
    if (
      !(
        await q(
          'SELECT o.id FROM offers o JOIN stores s ON s.id=o.store_id WHERE o.product_id=? AND s.merchant_id=?',
          [pid, a.mid],
        )
      ).length
    )
      fail('Producto ajeno.', 403)
    await q('INSERT INTO corrections SET ?', [
      { user_id: uid, product_id: pid, note: str(500).parse(b.note) },
    ])
  })
  write('add', create)
  write('edit', async (q, a, b, uid) => {
    const changes = z
      .array(
        z.object({ id, cents: money.optional(), stock: stock.optional(), archive: z.boolean().optional() }),
      )
      .min(1)
      .max(500)
      .parse(b.changes)
    if (changes.length > 1 && changes.some((c) => c.cents) && a.plan.level_no < 2)
      fail('Precios masivos solo en Pro.', 403)
    for (const c of changes) {
      const [o] = await q('SELECT * FROM offers WHERE id=? AND archived=0 FOR UPDATE', [c.id])
      if (!o) fail('Oferta inexistente', 404)
      own(a, o.store_id)
      if (!c.cents && !c.stock && !c.archive) fail('Falta el cambio.')
      await q(
        'UPDATE offers SET cents=?,stock=?,archived=?,checked_at=IF(?,UTC_TIMESTAMP(),checked_at) WHERE id=?',
        [c.cents ?? o.cents, c.stock ?? o.stock, !!c.archive, !!c.stock, c.id],
      )
      await log(q, c.id, uid)
    }
  })
  write('product', async (q, a, b, uid) => {
    const pid = id.parse(b.id),
      { photos, ...p } = product.parse(b)
    const [old] = await q('SELECT * FROM products WHERE id=? AND creator=? FOR UPDATE', [pid, a.mid])
    if (!old) fail('Ficha de otro comercio.', 403)
    if (
      (
        await q('SELECT id FROM offers WHERE product_id=? AND store_id NOT IN (?)', [
          pid,
          a.stores.map((s) => s.id),
        ])
      ).length
    )
      fail('Ficha compartida. Para cambiar la variante crea un artículo separado.')
    await validateImages(q, a.mid, photos)
    const before = await snapshot(q, pid)
    await revise(q, pid, p)
    await q('DELETE FROM product_images WHERE product_id=?', [pid])
    for (const url of photos) await q('INSERT INTO product_images SET ?', [{ product_id: pid, url }])
    await history(q, pid, uid, before)
  })
  write('collection', async (q, a, b) => {
    if (!a.plan.level_no) fail('Colecciones desde Básico.', 403)
    const keys = z.array(id).min(1).max(500).parse(b.ids)
    const collection = optional(60).parse(b.collection)
    const rows = await q('SELECT store_id FROM offers WHERE id IN (?) FOR UPDATE', [keys])
    for (const row of rows) own(a, row.store_id)
    await q('UPDATE offers SET collection=? WHERE id IN (?)', [collection, keys])
  })
  write('archived', async (q, a, b, uid) => {
    const [o] = await q('SELECT * FROM offers WHERE id=? AND archived=1 AND removed_at IS NULL FOR UPDATE', [
      id.parse(b.id),
    ])
    if (!o) fail('Oferta no encontrada', 404)
    own(a, o.store_id)
    if (b.action === 'restore') {
      if (a.used >= a.plan.capacity) fail('No quedan plazas en tu plan.', 409)
      await q("UPDATE offers SET archived=0,stock='Por confirmar',checked_at=UTC_TIMESTAMP() WHERE id=?", [
        o.id,
      ])
    } else if (b.action === 'remove') {
      const [p] = await q('SELECT creator FROM products WHERE id=? FOR UPDATE', [o.product_id])
      const [{ n }] = await q('SELECT COUNT(*) n FROM offers WHERE product_id=?', [o.product_id])
      if (p.creator !== a.mid || n !== 1) fail('Una ficha compartida solo se puede archivar.', 403)
      await q('UPDATE offers SET removed_at=UTC_TIMESTAMP() WHERE id=?', [o.id])
      await q('UPDATE products SET active=0 WHERE id=?', [o.product_id])
    } else fail('Acción inválida.')
    await log(q, o.id, uid)
  })
  const file = multer({
    storage: multer.memoryStorage(),
    limits: { files: 1, fileSize: 1048576, fields: 3 },
  }).single('file')
  get(
    '/business/template/:id',
    (r, res) =>
      tx(async (q) => {
        const a = await account(q, r.user.id, r.get('x-org'))
        if (a.plan.level_no !== 2) fail('Importación solo en Pro.', 403)
        await template(q, r, res)
      }),
    'comerciante',
  )
  const batch = (commit) => async (q, a, b, uid, r) => {
    if (a.plan.level_no !== 2) fail('Importación solo en Pro.', 403)
    const sid = id.parse(b.store_id)
    own(a, sid)
    const result = await inspect(q, a, r.file, sid, offer, product)
    if (!commit) return result
    if (result.errors.length || b.confirm !== result.fingerprint)
      fail(result.errors[0] || 'Repite la vista previa antes de confirmar.', 409)
    await q('INSERT INTO imports SET ?', [
      { store_id: sid, user_id: uid, fingerprint: result.fingerprint, quantity: result.rows.length },
    ])
    for (const row of result.rows) await create(q, a, row, uid)
    return { count: result.rows.length }
  }
  write('preview', batch(false), file)
  write('import', batch(true), file)
  write('plan', async (q, a, b, uid) => {
    if (a.owner !== uid) fail('Solo titular', 403)
    await q("UPDATE subscriptions SET state='Finalizada' WHERE merchant_id=? AND state='Pendiente'", [a.mid])
    await q("INSERT INTO subscriptions(merchant_id,plan_id,state) VALUES (?,?,'Pendiente')", [
      a.mid,
      id.parse(b.plan_id),
    ])
  })
  write('member', async (q, a, b, uid) => {
    if (a.owner !== uid) fail('Solo titular', 403)
    if (b.remove) {
      await q('DELETE FROM members WHERE merchant_id=? AND user_id=? AND user_id<>?', [
        a.mid,
        id.parse(b.remove),
        uid,
      ])
      return
    }
    if (a.plan.seats < 2) fail('Plan sin acceso de equipo.', 403)
    const [user] = await q('SELECT id FROM users WHERE email=? AND role="comerciante" AND active=1', [
      email.parse(b.email),
    ])
    if (!user || user.id === uid) fail('Revisa la cuenta comercial.')
    if ((await q('SELECT * FROM members WHERE merchant_id=?', [a.mid])).length >= a.plan.seats)
      fail('Equipo completo.')
    await q('INSERT INTO members SET ?', [{ merchant_id: a.mid, user_id: user.id }])
  })
}
