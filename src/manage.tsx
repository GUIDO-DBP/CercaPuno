import React, { useState } from 'react'
import { useApp, useData, send, Field, Form, Loading, Modal } from './ui'
const empty = { id: '', name: 'Seleccionar' }
const priorities = [
  { id: 'required', name: 'Obligatorio' },
  { id: 'recommended', name: 'Recomendado' },
  { id: 'optional', name: 'Opcional' },
]
export function extract(v: any) {
  const attributes = {}
  for (const k of Object.keys(v))
    if (k.startsWith('attr_')) {
      if (v[k] !== '') attributes[k.slice(5)] = v[k]
      delete v[k]
    }
  return { ...v, attributes }
}
function Types({ category, family, choose, required = false }: any) {
  const { data, error } = useData('families')
  if (!data) return <Loading error={error} />
  return (
    <Field
      key={category}
      name="family_id"
      label="Tipo de producto"
      options={[
        required ? empty : { id: '', name: 'Otro tipo' },
        ...data.filter((f) => f.category_id === +category),
      ]}
      value={family}
      onChange={(e) => {
        const sub = e.target.form?.elements.namedItem('sub') as HTMLInputElement
        if (sub && e.target.value && (!sub.value || data.some((f) => f.name === sub.value)))
          sub.value = e.target.selectedOptions[0].text
        choose(e.target.value)
      }}
      required={required}
    />
  )
}
export function Editor({ item }: any) {
  const { categories } = useApp(),
    [cat, category] = useState(item.category_id || categories[0].id),
    [family, choose] = useState(item.family_id || '')
  const { data: defs, error } = useData(family ? 'families/' + family : '')
  return (
    <>
      <Field label="Nombre" name="name" value={item.name} maxLength={140} />
      <Field
        label="Categoría"
        name="category_id"
        options={categories}
        value={cat}
        onChange={(e) => {
          category(+e.target.value)
          choose('')
        }}
      />
      <Types category={cat} family={family} choose={choose} />
      <Field label="Subcategoría" name="sub" value={item.sub} placeholder="Ej. Periféricos" />
      <Field label="Marca" name="brand" value={item.brand} required={false} />
      <Field label="Modelo" name="model" value={item.model} required={false} />
      {family ? (
        <section className="attributeSection">
          <h3>Características del producto</h3>
          <p>
            Indica los datos de esta variante. Deja vacíos los valores que desconozcas y usa la unidad
            indicada.
          </p>
          {!defs ? (
            <Loading error={error} />
          ) : (
            <div className="attributeFields">
              {defs.map((d) => {
                const options =
                  d.kind === 'boolean'
                    ? [empty, 'Sí', 'No']
                    : d.kind === 'select'
                      ? [empty, ...d.choices]
                      : undefined
                return (
                  <Field
                    key={d.id}
                    label={
                      d.label +
                      (d.unit ? ' (' + d.unit + ')' : '') +
                      ' · ' +
                      priorities.find((p) => p.id === d.priority)?.name
                    }
                    name={'attr_' + d.code}
                    value={+family === +item.family_id ? item.attributes?.[d.code] : undefined}
                    required={d.priority === 'required'}
                    options={options}
                    {...(d.kind === 'number'
                      ? { type: 'number', min: 0.0001, step: 'any' }
                      : { maxLength: 160 })}
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : (
        <small>
          Elige un tipo para ver sus características. Si no aparece en la lista, describe el artículo y su
          variante en las notas.
        </small>
      )}
      <Field label="Notas adicionales" name="specs" value={item.specs} required={false} maxLength={1000} />
      <Field
        label="Descripción"
        type="textarea"
        name="description"
        value={item.description}
        maxLength={2000}
      />
    </>
  )
}
export function Templates() {
  const { categories } = useApp(),
    [cat, set] = useState(categories[0].id),
    [family, choose] = useState(''),
    [msg, warn] = useState('')
  const { data: defs } = useData(family ? 'families/' + family : '')
  async function download(format: string) {
    try {
      const res = await fetch('/api/business/template/' + family + '?format=' + format, {
        headers: sessionStorage.org ? { 'x-org': sessionStorage.org } : {},
      })
      if (!res.ok) throw Error((await res.json()).error)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await res.blob())
      a.download = 'plantilla-' + family + '.' + format
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      warn('')
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <details className="typeTemplates">
      <summary>Plantilla con atributos por tipo</summary>
      <div className="attributeFields form">
        <Field
          name="cat"
          label="Categoría"
          options={categories}
          onChange={(e) => {
            set(+e.target.value)
            choose('')
          }}
        />
        <Types category={cat} family={family} choose={choose} required />
      </div>
      {defs && (
        <>
          <p>
            Completa la segunda fila. Escribe solo el número en columnas con unidades. Los campos con * son
            obligatorios.
          </p>
          {defs.map((d) => (
            <small key={d.id}>
              attr_{d.code} {d.priority === 'required' ? '*' : ''} · {d.label} {d.unit}{' '}
              {d.kind === 'boolean' ? 'Sí / No' : d.choices.join(' / ')}
            </small>
          ))}
          <div className="row">
            {['xlsx', 'csv'].map((ext) => (
              <button key={ext} className="outline" onClick={() => download(ext)}>
                Descargar {ext.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      )}
      {msg && <p role="alert">{msg}</p>}
    </details>
  )
}
async function update(path: string, body: any) {
  await send('quality/' + path, body)
  sessionStorage.saved = 'Cambios guardados'
  location.reload()
}
const Reason = () => <Field name="reason" label="Motivo para la auditoría" maxLength={300} />
function Attributes() {
  const { categories } = useApp(),
    [cat, set] = useState(categories[0].id),
    [family, choose] = useState(''),
    [kind, type] = useState('text')
  const { data: defs } = useData(family ? 'families/' + family : '')
  return (
    <details className="schema">
      <summary>Gestionar atributos por categoría</summary>
      <div className="form attributeFields">
        <Field
          label="Categoría"
          name="category_id"
          options={categories}
          onChange={(e) => {
            set(+e.target.value)
            choose('')
          }}
        />
        <Types category={cat} family={family} choose={choose} required />
      </div>
      <details>
        <summary>Nuevo tipo en esta categoría</summary>
        <Form wide submit={(v) => update('familia', { ...v, category_id: cat })}>
          <Field label="Nombre del tipo" name="name" maxLength={90} />
          <Reason />
        </Form>
      </details>
      {defs && (
        <>
          {defs.map((d) => (
            <details key={d.id}>
              <summary>
                {d.label} · {d.unit || d.choices.join(', ') || d.code} ·{' '}
                {priorities.find((p) => p.id === d.priority)?.name}
              </summary>
              <Form wide submit={(v) => update('atributo', { ...v, id: d.id, family_id: family })}>
                <Field label="Etiqueta" name="label" value={d.label} />
                <Field name="priority" label="Prioridad" options={priorities} value={d.priority} />
                <Reason />
              </Form>
            </details>
          ))}
          <h3>Agregar atributo</h3>
          <Form wide submit={(v) => update('atributo', { ...v, family_id: family })}>
            <Field name="code" label="Código · minúsculas sin espacios" pattern="[a-z][a-z0-9_]{0,39}" />
            <Field name="label" label="Etiqueta" maxLength={80} />
            <Field name="priority" label="Prioridad" options={priorities} value="recommended" />
            <Field
              name="kind"
              label="Tipo de dato"
              options={[
                { id: 'text', name: 'Texto' },
                { id: 'number', name: 'Número' },
                { id: 'boolean', name: 'Sí o no' },
                { id: 'select', name: 'Lista' },
              ]}
              onChange={(e) => type(e.target.value)}
            />
            {kind === 'number' && <Field name="unit" label="Unidad" required={false} />}
            {kind === 'select' && <Field name="choices" label="Opciones separadas por |" />}
            <Reason />
          </Form>
        </>
      )}
    </details>
  )
}
function Review({ row }: any) {
  const { data: item, error } = useData('quality/' + row.pid)
  if (!item) return <Loading error={error} />
  return (
    <>
      {row.note && (
        <>
          <p>Propuesta · {row.note}</p>
          <details>
            <summary>Rechazar propuesta</summary>
            <Form
              submit={(v) => update('correccion', { ...v, id: row.pid, request_id: row.id, reject: true })}
              button="Confirmar rechazo"
            >
              <Reason />
            </Form>
          </details>
        </>
      )}
      <Form
        wide
        button="Guardar corrección"
        submit={(v) => update('correccion', { ...extract(v), id: row.pid, request_id: row.id })}
      >
        <Editor item={item} />
        <Reason />
      </Form>
    </>
  )
}
export function Quality() {
  const { data, error } = useData('quality'),
    [filter, set] = useState(''),
    [row, open] = useState<any>(null),
    [query, search] = useState('')
  if (!data) return <Loading error={error} />
  const statuses = ['Completa', 'Parcial', 'Pendiente']
  return (
    <>
      <div className="qualitySummary">
        {statuses.map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => set(filter === s ? '' : s)}>
            <b>{data.items.filter((r) => r.quality === s).length}</b> {s}
          </button>
        ))}
      </div>
      <p className="muted">
        Una ficha completa incluye fotografía, descripción y todos los campos obligatorios y recomendados del
        tipo. Selecciona un estado para filtrar.
      </p>
      <Attributes />
      <h3>Propuestas de corrección · {data.requests.length}</h3>
      {data.requests.map((r) => (
        <div className="adminrow" key={r.id}>
          <div>
            <strong>{r.name}</strong>
            <p>{r.note}</p>
          </div>
          <button className="outline" onClick={() => open({ ...r, pid: r.product_id })}>
            Revisar
          </button>
        </div>
      ))}
      <div className="between catalogQuality">
        <input
          type="search"
          aria-label="Buscar ficha"
          placeholder="Nombre o modelo"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <a className="link" href="?v=products&duplicates=1">
          Revisar duplicados ↗
        </a>
      </div>
      {data.items
        .filter(
          (r) =>
            (!filter || r.quality === filter) &&
            (r.name + ' ' + r.model).toLowerCase().includes(query.toLowerCase()),
        )
        .map((r) => (
          <div className="adminrow" key={r.id}>
            <div>
              <b>
                #{r.id} · {r.name}
              </b>
              <small>
                {r.quality} · {r.filled} atributos {r.missing && ' · Falta ' + r.missing}
              </small>
            </div>
            <button className="outline" onClick={() => open({ pid: r.id })}>
              Corregir
            </button>
          </div>
        ))}
      {row && (
        <Modal title="Revisar ficha" close={() => open(null)}>
          <Review row={row} />
        </Modal>
      )}
    </>
  )
}
