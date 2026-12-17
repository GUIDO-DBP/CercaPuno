import { product } from './business.mjs'
import { snapshot, history, revise, coverage } from './technical.mjs'
import { db, tx, fail, id, str } from './db.mjs'
import { z } from 'zod'
const tables = {
  stores:
    "SELECT s.id,s.name,s.state,s.address,s.hours,s.phone,s.email,s.description,s.photos,s.whatsapp,s.lat,s.lng,(SELECT COUNT(*) FROM stores t WHERE t.id<>s.id AND (s.address=t.address OR s.name=t.name OR (s.phone<>'' AND s.phone=t.phone))) duplicates FROM stores s",
  users: 'SELECT id,name,email,role,active FROM users',
  offers:
    'SELECT o.id,p.name,s.name store,o.cents,o.stock,o.active,o.archived FROM offers o JOIN products p ON p.id=o.product_id JOIN stores s ON s.id=o.store_id',
  products:
    'SELECT p.id,p.name,p.brand,p.model,p.active,p.specs,(SELECT GROUP_CONCAT(t.id) FROM products t WHERE t.normalized=p.normalized AND t.id<>p.id) similar FROM products p',
  plans: 'SELECT * FROM plans',
  subscriptions:
    'SELECT b.id,u.name,p.name plan,b.state,b.starts,b.expires FROM subscriptions b JOIN merchants m ON m.id=b.merchant_id JOIN users u ON u.id=m.owner JOIN plans p ON p.id=b.plan_id',
  categories: 'SELECT id,name FROM categories',
  reports: 'SELECT id,offer_id,reason,resolved FROM reports',
  requests: 'SELECT id,term,qty FROM requests',
  misses: 'SELECT id,term,qty FROM misses',
  audit_logs: 'SELECT id,user_id,action,target,reason,created_at FROM audit_logs',
}
const table = z.enum(Object.keys(tables))
export function admin(get, post) {
  get(
    '/quality',
    async () => ({
      items: await coverage(),
      requests: await db(
        "SELECT c.*,p.name FROM corrections c JOIN products p ON p.id=c.product_id WHERE state='Pendiente' ORDER BY c.id",
      ),
    }),
    'admin',
  )
  get('/quality/:id', (r) => snapshot(db, id.parse(r.params.id)), 'admin')
  const audited = (path, fn) =>
    post(
      '/quality/' + path,
      (r) =>
        tx(async (q) => {
          const reason = str(300).parse(r.body.reason)
          const target = await fn(q, r.body, r.user.id)
          await q('INSERT INTO audit_logs SET ?', [
            { user_id: r.user.id, action: 'Ficha · ' + path, target, reason },
          ])
          return { id: target }
        }),
      'admin',
    )
  audited(
    'familia',
    async (q, b) =>
      (
        await q('INSERT INTO families SET ?', [
          { name: str(90).parse(b.name), category_id: id.parse(b.category_id) },
        ])
      ).insertId,
  )
  audited('atributo', async (q, b) => {
    const family_id = id.parse(b.family_id)
    if (!(await q('SELECT id FROM families WHERE id=? FOR UPDATE', [family_id])).length)
      fail('Tipo inexistente.')
    const priority = z.enum(['required', 'recommended', 'optional']).parse(b.priority),
      label = str(80).parse(b.label)
    if (b.id) {
      const key = id.parse(b.id)
      if (!(await q('SELECT id FROM attributes WHERE id=? AND family_id=?', [key, family_id])).length)
        fail('Campo incompatible.')
      await q('UPDATE attributes SET label=?,priority=? WHERE id=?', [label, priority, key])
      return key
    }
    const kind = z.enum(['number', 'text', 'select', 'boolean']).parse(b.kind)
    const code = z
      .string()
      .regex(/^[a-z][a-z0-9_]{0,39}$/)
      .parse(b.code)
    const unit =
      kind === 'number'
        ? z
            .string()
            .trim()
            .max(16)
            .regex(/^[a-zA-Z0-9%°Ω²³/]*$/)
            .parse(b.unit || '')
        : ''
    const choices =
      kind === 'select' ? z.array(str(80)).min(2).max(60).parse(str(1000).parse(b.choices).split('|')) : []
    if (new Set(choices).size !== choices.length) fail('Opciones repetidas.')
    return (
      await q('INSERT INTO attributes SET ?', [
        { family_id, code, label, unit, kind, choices: JSON.stringify(choices), priority },
      ])
    ).insertId
  })
  audited('correccion', async (q, b, uid) => {
    const pid = id.parse(b.id)
    const before = await snapshot(q, pid)
    if (b.request_id) {
      const updated = await q(
        "UPDATE corrections SET state=? WHERE id=? AND product_id=? AND state='Pendiente'",
        [b.reject ? 'Rechazada' : 'Aplicada', id.parse(b.request_id), pid],
      )
      if (!updated.affectedRows) fail('Propuesta ya revisada o ajena a esta ficha.', 409)
    }
    if (!b.reject) {
      const { photos, ...p } = product.parse(b)
      await revise(q, pid, p)
      await history(q, pid, uid, before)
    } else if (!b.request_id) fail('Elige una propuesta.')
    return pid
  })

  get(
    '/admin/:table',
    async (r) => {
      const t = table.parse(r.params.table),
        page = id.parse(r.query.page || 1),
        q = z
          .string()
          .max(100)
          .parse(r.query.q || '')
      const fields =
        {
          stores: 'name,address,state',
          users: 'name,email,role',
          subscriptions: 'name,plan,state',
          offers: 'name,store,stock',
          products: 'name,brand,model',
          reports: 'reason,offer_id',
          requests: 'term',
          misses: 'term',
          audit_logs: 'action,reason,target',
        }[t] || 'name'
      const items = await db(
        `SELECT *,COUNT(*) OVER() total FROM (${tables[t]}) v WHERE CONCAT_WS(' ',id,${fields}) LIKE ? ORDER BY id DESC LIMIT 12 OFFSET ?`,
        ['%' + q + '%', (page - 1) * 12],
      )
      const [stats] = await db(
        "SELECT (SELECT COUNT(*) FROM users WHERE active=1) users,(SELECT COUNT(DISTINCT o.product_id) FROM offers o JOIN allowed_offers a ON a.id=o.id JOIN stores s ON o.store_id=s.id JOIN products p ON o.product_id=p.id WHERE s.state='Aprobado' AND p.active=1 AND o.active=1) products,(SELECT COUNT(*) FROM subscriptions WHERE state='Pendiente') subscriptions,(SELECT COUNT(*) FROM requests) requests,(SELECT COUNT(*) FROM reports WHERE resolved=0) reports,(SELECT COUNT(*) FROM stores WHERE state='Pendiente') pending,(SELECT COUNT(*) FROM offers WHERE active=1 AND archived=0) offers,(SELECT COUNT(*) FROM events) events",
      )
      const filtered = r.query.duplicates === '1' && ['products', 'stores'].includes(t)
      if (filtered) {
        const dup = await db(
          `SELECT *,COUNT(*) OVER() total FROM (${tables[t]}) v WHERE ${t === 'products' ? 'similar IS NOT NULL' : 'duplicates>0'} AND CONCAT_WS(' ',id,${fields}) LIKE ? ORDER BY id DESC LIMIT 12 OFFSET ?`,
          ['%' + q + '%', (page - 1) * 12],
        )
        return { items: dup, total: dup[0]?.total || 0, stats }
      }
      return { items, total: items[0]?.total || 0, stats }
    },
    'admin',
  )
  post(
    '/admin/:table',
    async (r) =>
      tx(async (q) => {
        const t = table.parse(r.params.table),
          b = r.body,
          reason = str(300).parse(b.reason)
        let key = t === 'categories' && !b.id ? 0 : id.parse(b.id),
          change = {}
        const [old] = key ? await q('SELECT * FROM ' + t + ' WHERE id=? FOR UPDATE', [key]) : []
        if (key && !old) fail('Registro inexistente', 404)
        switch (t) {
          case 'stores':
            change.state = z.enum(['Aprobado', 'Suspendido', 'Rechazado', 'Pendiente']).parse(b.state)
            break
          case 'users':
            if (old.role === 'admin') fail('Cuenta protegida', 403)
            if (!b.active) await q('DELETE FROM sessions WHERE user_id=?', [key])
          case 'offers':
          case 'products':
            change.active = z.boolean().parse(b.active)
            break
          case 'reports':
            change.resolved = true
            break
          case 'plans':
            change = z
              .object({
                cents: z.coerce.number().int().min(0).max(999999),
                capacity: id.max(10000),
                branches: id.max(20),
                seats: id.max(2),
              })
              .parse(b)
            if (!old.level_no && change.cents) fail('El plan gratuito debe costar cero.')
            break
          case 'categories':
            change.name = str(80).parse(b.name)
            break
          case 'subscriptions':
            if (old.state !== 'Pendiente') fail('Solicitud ya procesada.')
            change.state = z.enum(['Activa', 'Rechazada']).parse(b.state)
            if (change.state === 'Activa') {
              await q('SELECT id FROM merchants WHERE id=? FOR UPDATE', [old.merchant_id])
              const [plan] = await q('SELECT * FROM plans WHERE id=?', [old.plan_id])
              const [usage] = await q(
                'SELECT COUNT(DISTINCT s.id) branches,COUNT(o.id) used FROM stores s LEFT JOIN offers o ON o.store_id=s.id AND o.archived=0 WHERE s.merchant_id=?',
                [old.merchant_id],
              )
              if (usage.used > plan.capacity || usage.branches > plan.branches)
                fail('La cuenta supera el plan solicitado.')
              await q("UPDATE subscriptions SET state='Finalizada' WHERE merchant_id=? AND state='Activa'", [
                old.merchant_id,
              ])
              change.starts = new Date()
              change.expires = plan.level_no ? new Date(Date.now() + 30 * 86400000) : null
            }
            break
          default:
            fail('Solo lectura.', 403)
        }
        if (key) await q('UPDATE ' + t + ' SET ? WHERE id=?', [change, key])
        else key = (await q('INSERT INTO categories SET ?', [change])).insertId
        await q('INSERT INTO audit_logs SET ?', [
          {
            user_id: r.user.id,
            action: (t + ' ' + JSON.stringify(change)).slice(0, 80),
            target: key,
            reason,
          },
        ])
        return { id: key }
      }),
    'admin',
  )
}
