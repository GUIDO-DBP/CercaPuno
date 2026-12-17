import { familyName } from './profiles.mjs'
import { definitions, values, writeProfile } from './technical.mjs'
import { pool, db, tx, hash, demo, norm, main } from './db.mjs'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
if (!demo || !(await db('SELECT 1 FROM migrations WHERE demo=1')).length) throw Error('Solo demo')
export let testKey
const shops = [
  'Altiplano Digital',
  'Conecta Sur',
  'Lago Tech',
  'Circuito Andino',
  'Punto USB',
  'Bazar Kantuta',
  'Casa Totora',
  'Papel y Color',
  'Misky Hogar',
  'Bazar del Sol',
]
const locations = {
  2: [-15.8438, -70.028],
  3: [-15.839, -70.026],
  5: [-15.8345, -70.0268],
  7: [-15.832, -70.019],
  8: [-15.8467, -70.0255],
}
await tx(async (q) => {
  if (
    (await q('SELECT id FROM users LIMIT 1 FOR UPDATE')).length ||
    (await q('SELECT id FROM products LIMIT 1')).length
  ) {
    console.log('Ya hay datos. Se conservan las cuentas y el catálogo existentes.')
    return
  }
  const demoData = fs.readFileSync('server/demo-details.txt', 'utf8').trim().split(/\r?\n/)
  const defs = await definitions(q)
  const families = await q('SELECT * FROM families')
  const secret = randomBytes(15).toString('base64url')
  const pass = await hash(secret)
  if (process.env.NODE_ENV === 'test') testKey = secret
  for (const [i, name] of [...shops, 'Administración Demo', 'Consumidor Demo'].entries()) {
    const role = i < 10 ? 'comerciante' : i === 10 ? 'admin' : 'consumidor'
    const user = {
      id: i + 1,
      name,
      email: (i === 0 || i >= 10 ? role : 'tienda' + (i + 1)) + '@demo.test',
      role,
      pass,
    }
    await q('INSERT INTO users SET ?', [user])
    if (i >= 10) continue
    const mid = i + 1
    await q('INSERT INTO merchants(id,owner) VALUES (?,?)', [mid, mid])
    await q('INSERT INTO members(merchant_id,user_id) VALUES (?,?)', [mid, mid])
    await q(
      "INSERT INTO subscriptions(merchant_id,plan_id,state,starts,expires) VALUES (?,?,'Activa',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 YEAR)",
      [mid, i === 0 || i === 5 ? 3 : 2],
    )
    await q('INSERT INTO stores SET ?', [
      {
        id: mid,
        merchant_id: mid,
        name,
        sector: i < 5 ? 'Tecnología y electrónica' : 'Bazar y variedades',
        description:
          i < 5
            ? 'Accesorios y componentes para estudio, trabajo y proyectos.'
            : 'Artículos para la casa, cocina y escritorio.',
        address: 'Pasaje Demo ' + (101 + i * 31) + ', Puno',
        lat: locations[i]?.[0] ?? -15.8402 + (i - 4) * 0.002,
        lng: locations[i]?.[1] ?? -70.022 + (i % 3) * 0.005,
        hours: 'Lun a sáb · 9:00 a 19:00',
        state: 'Aprobado',
        email: user.email,
        photos: '[]',
      },
    ])
  }
  for (const [i, p] of [2, 19, 8, 57, 49, 41, 33, 61].entries())
    await q('UPDATE categories SET picture=? WHERE id=?', ['/demo/' + p + '.webp', i + 1])
  for (const [i, line] of fs.readFileSync('server/items.txt', 'utf8').trim().split(/\r?\n/).entries()) {
    const [name, price, sub, specs, alias = '', brand = '', model = ''] = line.split('|'),
      id = i + 1
    const category_id = [1, 1, 1, 1, 2, 2, 3, 3, 7, 7, 6, 6, 5, 5, 4, 8][i >> 2]
    const store = (j) => (i < 32 ? 1 : 6) + ((i + j) % 5)
    const [description, ...parts] = demoData[i].split('|')
    const family = families.find((f) => f.category_id === category_id && f.name === familyName(i))
    if (!family) throw Error('Falta el tipo del producto ' + id + '. Revisa las migraciones.')
    const rows = values(
      defs.filter((d) => d.family_id === family.id),
      Object.fromEntries(parts.map((v) => v.split('='))),
    )
    const product = {
      id,
      name,
      sub,
      specs,
      brand,
      model,
      description,
      creator: store(0),
      category_id,
      normalized: norm(name),
      terms: norm([name, alias, brand, model, sub].join(' ')),
      featured: [57, 49, 3, 1].indexOf(id) + 1,
    }
    await q('INSERT INTO products SET ?', [product])
    await writeProfile(q, id, { family_id: family.id, rows })
    await q('INSERT INTO product_images(product_id,url) VALUES (?,?)', [id, '/demo/' + id + '.webp'])
    for (let j = 0; j < (id === 1 || id === 33 ? 3 : 2); j++) {
      const sid = id === 33 ? 6 + j : store(j),
        cents = id === 1 ? [2800, 3000, 2700][j] : Math.round(+price * 100) + j * (+price < 10 ? 50 : 200)
      const stock = j === 1 && i % 4 === 2 ? 'Agotado' : 'Disponible'
      const { insertId } = await q('INSERT INTO offers SET ?', [
        {
          store_id: sid,
          product_id: id,
          cents,
          stock,
          checked_at: new Date(Date.now() - 3600000 * (j === 2 || i % 11 === 7 ? 80 : (i % 9) + j)),
        },
      ])
      await q(
        'INSERT INTO offer_status_history(offer_id,user_id,cents,stock,created_at) SELECT id,store_id,cents,stock,checked_at FROM offers WHERE id=?',
        [insertId],
      )
    }
  }
  if (!testKey) {
    fs.mkdirSync('.runtime', { recursive: true, mode: 0o700 })
    fs.writeFileSync('.runtime/clave-demo.txt', secret + '\n', { mode: 0o600, flag: 'wx' })
    console.log('Clave inicial de muestra en .runtime/clave-demo.txt')
  }
  console.log('64 artículos · 10 tiendas · demo')
})
if (main(import.meta.url)) await pool.end()
