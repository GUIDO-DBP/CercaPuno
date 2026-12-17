import React, { useState } from 'react'
import { useData, useApp, Loading, Field, money, Photo } from './ui'
export function TechFilters({ params, store }: any) {
  const { categories, facets } = useApp()
  const [category, setCat] = useState(params.get('category') || ''),
    [sub, setSub] = useState(params.get('sub') || ''),
    [family, setFamily] = useState(params.get('family') || '')
  const filter = new URLSearchParams()
  if (category) filter.set('category', category)
  if (sub) filter.set('sub', sub)
  if (family) filter.set('family', family)
  if (store) filter.set('store', store.id)
  const { data, error } = useData('spec-filters?' + filter)
  const subs = Array.from(
    new Set(
      facets
        .filter((x) => !category || x.category_id === +category)
        .map((x) => x.sub)
        .filter(Boolean),
    ),
  ).sort()
  const all = { id: '', name: 'Todas las opciones' }
  return (
    <>
      <Field
        name="category"
        label="Categoría"
        options={[all, ...categories]}
        required={false}
        value={category}
        onChange={(e) => {
          setCat(e.target.value)
          setSub('')
          setFamily('')
        }}
      />
      <Field
        key={'s' + category}
        name="sub"
        label="Subcategoría"
        options={[all, ...subs]}
        required={false}
        value={sub}
        onChange={(e) => {
          setSub(e.target.value)
          setFamily('')
        }}
      />
      {data && data.types.length > 0 && (
        <Field
          key={'f' + category + sub}
          name="family"
          label="Tipo de producto"
          required={false}
          options={[
            all,
            ...data.types.map((t) => ({
              ...t,
              name: category ? t.name : t.name + ' · ' + categories.find((c) => c.id === t.category_id)?.name,
            })),
          ]}
          value={family}
          onChange={(e) => setFamily(e.target.value)}
        />
      )}
      {error && <small role="alert">{error}</small>}
      {data?.filters.map((d) => (
        <Field
          name={'attr_' + d.id}
          key={d.id}
          label={d.label}
          required={false}
          options={[all, ...d.options]}
          value={params.get('attr_' + d.id) || ''}
        />
      ))}
    </>
  )
}
const value = (d) => (d?.val ? [d.val, d.unit].filter(Boolean).join(' ') : 'No especificado')
export function Highlights({ product: p }: any) {
  const top = p.technical.filter((d) => d.val).slice(0, 4)
  return top.length ? (
    <dl className="highlights">
      {top.map((d) => (
        <div key={d.code}>
          <dt>{d.label}</dt>
          <dd>{value(d)}</dd>
        </div>
      ))}
    </dl>
  ) : null
}
export function Specs({ p }: any) {
  const { data: other } = useData(p.family ? 'similar/' + p.id : '')
  const [ids, select] = useState<number[]>([p.id])
  const { data: rows, error } = useData(ids.length > 1 ? 'technical?ids=' + ids.join(',') : '')
  const fields = p.technical.filter((d) => d.val || d.priority !== 'optional')
  return (
    <>
      <nav className="specNav" aria-label="Secciones de la ficha">
        <a href="#ficha">Ficha técnica</a>
        <a href="#ofertas">Ofertas y mapa</a>
        {!!other?.length && <a href="#modelos">Comparar productos</a>}
      </nav>
      <section id="ficha" className="techSection">
        <div>
          <span className="kicker">{p.family || p.sub}</span>
          <h2>Ficha técnica</h2>
          <p>{p.description}</p>
          {p.specs && !p.description?.includes(p.specs) && <small>{p.specs}</small>}
          <p className="muted">
            Actualización de ficha · {new Date(p.updated_at).toLocaleDateString('es-PE')}
          </p>
          {p.family && (
            <a className="link" href={'/explorar?category=' + p.category_id + '&family=' + p.family_id}>
              Filtrar por características ↗
            </a>
          )}
        </div>
        {fields.length > 0 ? (
          <dl className="specList">
            {fields.map((d) => (
              <div key={d.code}>
                <dt>{d.label}</dt>
                <dd>{value(d)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>Especificaciones pendientes de registro.</p>
        )}
      </section>
      {!!other?.length && (
        <section id="modelos" className="techCompare">
          <h2>Comparar productos</h2>
          <p>
            Elige hasta tres alternativas de la familia «{p.family}» para comparar con {p.name}. El fondo
            marfil señala valores distintos.
          </p>
          <div className="row">
            {other.map((x) => (
              <label key={x.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(x.id)}
                  disabled={ids.length === 4 && !ids.includes(x.id)}
                  onChange={(e) => select(e.target.checked ? [...ids, x.id] : ids.filter((k) => k !== x.id))}
                />{' '}
                {x.name} {x.brand} {x.model} · #{x.id}
              </label>
            ))}
          </div>
          {ids.length > 1 && (rows ? <Comparison rows={rows} /> : <Loading error={error} />)}
        </section>
      )}
    </>
  )
}
function Comparison({ rows }: any) {
  const fields = Array.from(
    new Set<string>(
      rows.flatMap((p) => p.technical.filter((d) => d.val || d.priority !== 'optional').map((d) => d.code)),
    ),
  )
  return (
    <div className="techScroll" tabIndex={0} role="region" aria-label="Especificaciones comparadas">
      <table>
        <caption>Comparación técnica · {rows.length} productos</caption>
        <thead>
          <tr>
            <th scope="col">Producto</th>
            {rows.map((p) => (
              <th scope="col" key={p.id}>
                <a href={'/producto/' + p.id}>
                  <Photo src={p.images[0]} alt={p.name} />
                  {p.name} ↗
                </a>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            [
              'Marca y modelo',
              (p) => [p.brand || 'No especificado', p.model || 'No especificado'].join(' · '),
            ],
            [
              'Precio desde',
              (p) => {
                const prices = p.offers.filter((o) => o.status !== 'Agotado').map((o) => o.cents)
                return prices.length ? money(Math.min(...prices)) : 'Agotado'
              },
            ],
            [
              'Comercios y disponibilidad',
              (p) =>
                p.offers.map((o) => (
                  <small key={o.id}>
                    <a href={'/comercio/' + o.id}>{o.name}</a> · {o.status}
                  </small>
                )),
            ],
            ...fields.map((code) => [
              rows.flatMap((p) => p.technical).find((d) => d.code === code).label,
              (p) => value(p.technical.find((d) => d.code === code)),
            ]),
          ].map(([label, read]: any, i) => {
            const cells = rows.map(read),
              diff =
                i !== 2 &&
                new Set(cells.filter((c) => !c.includes('No especificado') && c !== 'Agotado')).size > 1
            return (
              <tr key={i} className={diff ? 'different' : ''}>
                <th scope="row">{label}</th>
                {cells.map((cell, k) => (
                  <td key={k}>{cell}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
