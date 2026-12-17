import { checkProfile, definitions } from './technical.mjs'
import { parse } from 'csv-parse/sync'
import { unzipSync, strFromU8 } from 'fflate'
import read from 'read-excel-file/node'
import { digest, fail } from './db.mjs'
const fields = 'name category_id family_id sub brand model description specs cents stock product_id'.split(
  ' ',
)
async function spreadsheet(file) {
  if (!file || !file.size || file.size > 1024 * 1024) fail('Selecciona un CSV o XLSX de hasta 1 MB.')
  try {
    if (/\.csv$/i.test(file.originalname)) {
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer)
      if (raw.includes('\0')) throw Error()
      return parse(raw, {
        skip_empty_lines: true,
        bom: true,
        trim: true,
        delimiter: raw.split('\n')[0].includes(';') ? ';' : ',',
      })
    }
    if (!/\.xlsx$/i.test(file.originalname)) throw Error()
    let bytes = 0,
      count = 0
    const entries = unzipSync(file.buffer, {
      filter(f) {
        bytes += f.originalSize
        if (++count > 150 || bytes > 5_000_000 || /vbaProject|externalLinks|\.\.\//i.test(f.name))
          throw Error()
        return true
      },
    })
    if (!entries['xl/workbook.xml']) throw Error()
    for (const [key, val] of Object.entries(entries))
      if (key.endsWith('.xml')) {
        const xml = strFromU8(val)
        if (/<!DOCTYPE|<!ENTITY|<f[ >]|<f\/>/i.test(xml)) throw Error()
        if (key.includes('worksheets/') && (/\br="[A-Z]{3,}\d+"/.test(xml) || /\br="[A-Z]*\d{5,}"/.test(xml)))
          throw Error()
      }
    const sheets = await read(file.buffer)
    if (sheets.length !== 1) throw Error()
    return sheets[0].data
  } catch {
    fail('Archivo no válido. Usa CSV UTF-8 o XLSX de una hoja sin fórmulas, macros ni enlaces externos.')
  }
}
export async function inspect(q, a, file, sid, offer, product) {
  const [header, ...lines] = await spreadsheet(file)
  if (!lines.length || lines.length > 400) fail('Se requieren entre 1 y 400 filas.')
  const keys = header.map((k) => String(k).trim())
  if (
    new Set(keys).size !== keys.length ||
    keys.some((k) => !fields.includes(k) && !/^attr_[a-z][a-z0-9_]{0,39}$/.test(k)) ||
    !['cents', 'stock'].every((k) => keys.includes(k)) ||
    (!keys.includes('product_id') &&
      !['name', 'category_id', 'sub', 'description'].every((k) => keys.includes(k)))
  )
    fail('Columnas incorrectas o duplicadas. Utiliza la plantilla descargable.')
  const cats = new Set((await q('SELECT id FROM categories')).map((c) => c.id))
  const known = await q(
    'SELECT p.id,p.name,p.brand,p.model,p.specs FROM products p JOIN offers o ON o.product_id=p.id WHERE o.store_id=?',
    [sid],
  )
  const existing = await q(
    'SELECT DISTINCT v.product_id,d.code,v.display_value FROM product_values v JOIN attributes d ON d.id=v.attribute_id JOIN offers o ON o.product_id=v.product_id WHERE o.store_id=?',
    [sid],
  )
  for (const row of known)
    row.attributes = Object.fromEntries(
      existing.filter((v) => v.product_id === row.id).map((v) => [v.code, v.display_value]),
    )
  const key = (o) =>
    [
      o.name,
      o.brand,
      o.model,
      o.specs,
      JSON.stringify(
        Object.entries(o.attributes || {})
          .filter(([, v]) => v !== '')
          .sort(),
      ),
    ]
      .map((k) =>
        String(k || '')
          .trim()
          .toLowerCase(),
      )
      .join('|')
  const identities = new Set(known.map(key))
  const ids = new Set(known.map((o) => o.id))
  const rows = [],
    errors = []
  if (a.used + lines.length > a.plan.capacity) errors.push('El lote supera el límite del plan.')
  for (const [i, line] of lines.entries()) {
    const row = Object.fromEntries(keys.map((k, j) => [k, String(line[j] ?? '').trim()]))
    row.attributes = Object.fromEntries(
      keys.filter((k) => k.startsWith('attr_') && row[k]).map((k) => [k.slice(5), row[k]]),
    )
    if (!row.product_id) delete row.product_id
    const draft = offer.safeParse({ ...row, store_id: sid }),
      p = product.safeParse(row)
    const issue = (msg) => errors.push('Fila ' + (i + 2) + ' · ' + msg)
    if (line.length > keys.length || !draft.success) {
      issue('Revisa precio en céntimos, estado e identificadores.')
      continue
    }
    const o = draft.data
    if (o.product_id) {
      const [linked] = await q('SELECT id,name,brand,model,specs FROM products WHERE id=? AND active=1', [
        o.product_id,
      ])
      if (
        row.family_id ||
        Object.keys(row.attributes).length ||
        !linked ||
        ['name', 'brand', 'model', 'specs'].some((k) => row[k] && row[k] !== linked[k])
      ) {
        issue('ID inexistente o la variante no coincide.')
        continue
      }
      if (ids.has(o.product_id)) {
        issue('Ficha ya vinculada o repetida.')
        continue
      }
      ids.add(o.product_id)
      Object.assign(o, { name: linked.name, brand: linked.brand, model: linked.model, specs: linked.specs })
    } else {
      if (!p.success || !cats.has(p.data.category_id)) {
        issue('Revisa nombre, categoría, subcategoría y descripción.')
        continue
      }
      try {
        const profile = await checkProfile(q, p.data)
        const cols = keys.filter((k) => k.startsWith('attr_'))
        if (cols.length) {
          const defs = profile ? await definitions(q, profile.family_id) : []
          if (cols.some((k) => !defs.some((d) => 'attr_' + d.code === k)))
            fail('Columnas incompatibles con el tipo.')
        }
      } catch (e) {
        if (e.status !== 400) throw e
        issue(e.message)
        continue
      }
      Object.assign(o, p.data)
    }
    if (identities.has(key(o))) {
      issue('Variante repetida, incluso en archivo. Revisa las publicaciones archivadas.')
      continue
    }
    identities.add(key(o))
    rows.push(o)
  }
  const fingerprint = digest(JSON.stringify(rows))
  if ((await q('SELECT id FROM imports WHERE store_id=? AND fingerprint=?', [sid, fingerprint])).length)
    errors.push('Este lote ya se importó.')
  return { rows, errors, fingerprint }
}
export async function template(q, r, res) {
  const [family] = await q('SELECT * FROM families WHERE id=?', [Number(r.params.id) || 0])
  if (!family) fail('Tipo inexistente.')
  const attrs = await definitions(q, family.id)
  const columns = [...fields.filter((k) => k !== 'product_id'), ...attrs.map((a) => 'attr_' + a.code)]
  const rows = [
    columns,
    columns.map((k) =>
      k === 'category_id'
        ? family.category_id
        : k === 'family_id'
          ? family.id
          : k === 'sub'
            ? family.name
            : '',
    ),
  ]
  const csv = r.query.format === 'csv'
  res.attachment('plantilla-' + family.id + (csv ? '.csv' : '.xlsx'))
  if (csv)
    return res.send(
      '\ufeff' +
        rows
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(','),
          )
          .join('\r\n'),
    )
  const write = (await import('write-excel-file/node')).default
  res.send(await write(rows.map((row) => row.map((value) => ({ value })))).toBuffer())
}
