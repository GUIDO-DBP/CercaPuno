import { db, fail, id, str, norm } from './db.mjs'
import { z } from 'zod'
export const parseJSON = (v) => (typeof v === 'string' ? JSON.parse(v) : v)
export const fields = {
  family_id: z.union([id, z.literal('')]).optional(),
  attributes: z
    .record(
      z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
      z.union([z.boolean(), z.number(), z.string().trim().max(160)]),
    )
    .default({}),
}
export async function definitions(q = db, fid) {
  const list = await q(
    'SELECT * FROM attributes ' + (fid ? 'WHERE family_id=?' : '') + ' ORDER BY id',
    fid ? [fid] : [],
  )
  return list.map((d) => ({ ...d, choices: parseJSON(d.choices) }))
}
export async function families(q = db) {
  return q('SELECT * FROM families ORDER BY name,category_id')
}
export function values(defs, input) {
  const result = []
  for (const k of Object.keys(input))
    if (!defs.some((d) => d.code === k)) fail('Atributo ajeno al tipo seleccionado: ' + k)
  for (const d of defs) {
    let v = String(input[d.code] ?? '').trim()
    if (!v) {
      if (d.priority === 'required') fail('Completa ' + d.label + ' o guarda un borrador.')
      continue
    }
    const bad = () => fail('Revisa ' + d.label + (d.unit ? ' en ' + d.unit : '') + '.')
    let numeric = null,
      bool = null
    if (d.kind === 'number') {
      const raw = v.replace(',', '.')
      if (
        !/^\d{1,10}(\.\d{1,4})?$/.test(raw) ||
        +raw <= 0 ||
        (['hojas', 'unidades', 'teclas', 'puntos'].includes(d.unit) && !Number.isInteger(+raw))
      )
        bad()
      numeric = +raw
      v = String(numeric)
    } else if (d.kind === 'select') {
      v = d.choices.find((c) => norm(c) === norm(v))
      if (!v) bad()
    } else if (d.kind === 'boolean') {
      if (!['1', 'si', 'true', '0', 'no', 'false'].includes(norm(v))) bad()
      bool = Number(['1', 'si', 'true'].includes(norm(v)))
      v = bool ? 'Sí' : 'No'
    }
    const normalized = norm(v + ' ' + d.unit)
    if (!normalized || normalized.length > 220) bad()
    result.push({
      attribute_id: d.id,
      display_value: v,
      numeric_value: numeric,
      bool_value: bool,
      normalized,
    })
  }
  return result
}
export async function checkProfile(q, p) {
  let family = p.family_id
  if (!family) {
    const [match] = await q('SELECT id FROM families WHERE category_id=? AND name=?', [p.category_id, p.sub])
    family = match?.id
  }
  if (!family) {
    if (/^(memoria ram|ram|teclado|cargador|audifonos?|cuaderno|recipiente|cable hdmi)\b/.test(norm(p.name)))
      fail('Elige el tipo correspondiente para completar las características.')
    if (Object.keys(p.attributes).length) fail('Selecciona el tipo de producto.')
    return null
  }
  const [f] = await q('SELECT * FROM families WHERE id=? AND category_id=? FOR UPDATE', [
    family,
    p.category_id,
  ])
  if (!f) fail('El tipo no pertenece a la categoría.')
  const defs = await definitions(q, f.id)
  const rows = values(defs, p.attributes)
  // Rechazar conflictos explícitos entre el título comercial y las medidas de la ficha.
  for (const v of rows) {
    const d = defs.find((d) => d.id === v.attribute_id)
    if (['gb', 'potencia', 'longitud', 'litros', 'hojas', 'ddr', 'mhz', 'formato'].includes(d.code)) {
      const pattern = v.normalized.replace(/\d+(decimal\d+)?/, '[0-9]+(?:decimal[0-9]+)?')
      const claims = norm(p.name)
        .split(' ')
        .filter((t) => new RegExp('^' + pattern + '$').test(t))
      if (claims.some((t) => t !== v.normalized)) fail('El nombre y el campo ' + d.label + ' no coinciden.')
    }
  }
  return { family_id: f.id, rows }
}
export async function writeProfile(q, pid, profile) {
  await q('DELETE FROM product_profiles WHERE product_id=?', [pid])
  if (!profile) return
  await q('INSERT INTO product_profiles SET ?', [{ product_id: pid, family_id: profile.family_id }])
  if (profile.rows.length)
    await q(
      'INSERT INTO product_values(product_id,family_id,attribute_id,display_value,numeric_value,bool_value,normalized) VALUES ?',
      [
        profile.rows.map((v) => [
          pid,
          profile.family_id,
          v.attribute_id,
          v.display_value,
          v.numeric_value,
          v.bool_value,
          v.normalized,
        ]),
      ],
    )
}
export async function details(q, pid) {
  const [f] = await q(
    'SELECT f.* FROM product_profiles p JOIN families f ON f.id=p.family_id WHERE product_id=?',
    [pid],
  )
  if (!f) return { family_id: null, technical: [], attributes: {} }
  const technical = await q(
    'SELECT a.code,a.label,a.unit,a.priority,v.display_value val FROM attributes a LEFT JOIN product_values v ON v.attribute_id=a.id AND v.product_id=? WHERE a.family_id=? ORDER BY a.id',
    [pid, f.id],
  )
  return {
    family_id: f.id,
    family: f.name,
    technical,
    attributes: Object.fromEntries(technical.filter((t) => t.val).map((t) => [t.code, t.val])),
  }
}
export async function coverage(q = db) {
  const rows =
    await q(`SELECT p.id,p.name,p.category_id,p.brand,p.model,p.sub,p.description,p.specs,p.active,f.id family_id,f.name family,
 (SELECT count(*) FROM product_images i WHERE i.product_id=p.id) images,
 (SELECT count(*) FROM offers o WHERE o.product_id=p.id) offers,
 (SELECT count(*) FROM product_values v WHERE v.product_id=p.id) filled,
 (SELECT GROUP_CONCAT(a.label ORDER BY a.id SEPARATOR ', ') FROM attributes a LEFT JOIN product_values v ON v.attribute_id=a.id AND v.product_id=p.id WHERE a.family_id=f.id AND a.priority<>'optional' AND v.attribute_id IS NULL) missing
 FROM products p LEFT JOIN product_profiles pf ON pf.product_id=p.id LEFT JOIN families f ON f.id=pf.family_id ORDER BY p.id DESC`)
  for (const r of rows) {
    const gaps = [
      !r.family && 'Tipo',
      !r.description && 'Descripción',
      !r.images && 'Foto',
      r.missing,
    ].filter(Boolean)
    r.missing = gaps.join(', ')
    r.quality = !r.filled ? 'Pendiente' : gaps.length ? 'Parcial' : 'Completa'
  }
  return rows
}
export async function snapshot(q, pid) {
  const [p] = await q(
    'SELECT name,category_id,sub,brand,model,description,specs FROM products WHERE id=? FOR UPDATE',
    [pid],
  )
  if (!p) fail('Ficha inexistente', 404)
  const { family_id, attributes } = await details(q, pid)
  const photos = (await q('SELECT url FROM product_images WHERE product_id=? ORDER BY id', [pid])).map(
    (i) => i.url,
  )
  return { ...p, family_id, attributes, photos }
}
export async function history(q, pid, uid, before) {
  await q('INSERT INTO profile_history SET ?', [
    {
      product_id: pid,
      user_id: uid,
      previous_data: JSON.stringify(before),
      new_data: JSON.stringify(await snapshot(q, pid)),
    },
  ])
}
export const identity = (p) => ({
  normalized: norm(p.name),
  terms: norm([p.name, p.brand, p.model, p.sub, p.specs].join(' ')),
})
export async function revise(q, pid, p) {
  const { family_id, attributes, ...plain } = p
  const current = await details(q, pid)
  if (current.family_id && !family_id) fail('Conserva el tipo de producto o elige otro compatible.')
  const profile = await checkProfile(q, p)
  await q('UPDATE products SET ? WHERE id=?', [{ ...plain, ...identity(p) }, pid])
  await writeProfile(q, pid, profile)
}
