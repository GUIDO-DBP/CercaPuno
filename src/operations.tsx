import { Templates } from './manage'
import React, { useState } from 'react'
import { money, send, Field, date, Photo } from './ui'
export function Batch({ a }: any) {
  const [preview, set] = useState<any>(null),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  return (
    <details className="batchPanel">
      <summary>Importar XLSX o CSV</summary>
      <p>
        Hasta 400 filas y 1 MB. Usa precios en céntimos y una hoja sin fórmulas. Para vincular una ficha
        exacta, añade la columna product_id con su identificador.
      </p>
      <div className="row">
        <a className="link" href="/plantilla.xlsx" download>
          Plantilla Excel ↓
        </a>
        <a className="link" href="/plantilla.csv" download>
          Plantilla CSV ↓
        </a>
      </div>
      <Templates />
      <details>
        <summary>Códigos de categoría</summary>
        <Codes />
      </details>
      <form
        className="form"
        onChange={() => {
          set(null)
          warn('')
        }}
        onSubmit={async (e) => {
          e.preventDefault()
          const body = new FormData(e.currentTarget)
          const commit = !!preview && !preview.errors.length
          if (commit) body.append('confirm', preview.fingerprint)
          try {
            wait(true)
            warn('')
            const d = await send('business/' + (commit ? 'import' : 'preview'), body)
            if (commit) {
              sessionStorage.saved = d.count + ' publicaciones importadas'
              location.reload()
            } else set(d)
          } catch (e: any) {
            warn(e.message)
            set(null)
          } finally {
            wait(false)
          }
        }}
      >
        <fieldset disabled={busy}>
          <Field name="store_id" options={a.stores} label="Establecimiento" />
          <Field name="file" type="file" accept=".xlsx,.csv" label="Archivo XLSX o CSV" />
        </fieldset>
        {preview && (
          <>
            <h3>Vista previa · {preview.rows.length} filas válidas</h3>
            <div className="reviewList">
              {preview.errors.map((err, i) => (
                <p key={i} className="error">
                  {err}
                </p>
              ))}
              {preview.rows.map((r, i) => (
                <div className="between" key={i}>
                  <b>
                    {r.name} {r.brand} {r.model}
                    <small>
                      {Object.entries(r.attributes || {})
                        .filter(([, v]) => v !== '')
                        .map(([k, v]) => k + ' · ' + v)
                        .join(' / ')}
                    </small>
                  </b>
                  <span>
                    {money(r.cents)} · {r.stock}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="btn" disabled={busy || !!preview?.errors.length}>
          {busy ? 'Procesando…' : preview ? 'Confirmar importación' : 'Vista previa'}
        </button>
      </form>
    </details>
  )
}
import { useApp } from './ui'
function Codes() {
  return (
    <p>
      {useApp()
        .categories.map((c) => c.id + ' · ' + c.name)
        .join(' / ')}
    </p>
  )
}
export function Bars({ rows }: any) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  if (!rows.some((r) => r.n > 0))
    return (
      <p className="note">
        Aún no se registran consultas. Comparte el perfil público de tu local para dar a conocer el catálogo.
      </p>
    )
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={i}>
          <div className="between">
            {r.name || r.day_label + ' · ' + r.kind}
            <strong>{r.n}</strong>
          </div>
          <meter aria-label={r.name || r.kind} min={0} value={r.n} max={max} />
        </div>
      ))}
    </div>
  )
}
export function Records({ data, view, edit, labels }: any) {
  const [detail, open] = useState(0)
  const render = (k, v) =>
    ['active', 'resolved', 'archived'].includes(k)
      ? v
        ? 'Sí'
        : 'No'
      : k === 'cents'
        ? money(v)
        : ['starts', 'expires', 'created_at', 'updated_at'].includes(k)
          ? date(v)
          : v
  return (
    <div className="records" role="table" aria-label="Registros">
      <div className="record" role="row">
        {['Registro', 'Detalle', 'Estado', 'Acciones'].map((l) => (
          <b key={l} role="columnheader">
            {l}
          </b>
        ))}
      </div>
      {data.items.map((o) => (
        <div key={o.id} role="rowgroup">
          <div className="record" role="row">
            <strong role="cell">
              {o.name || o.term || o.reason || o.action}
              <small>#{o.id}</small>
            </strong>
            <span role="cell">
              {o.address ||
                o.store ||
                o.role ||
                o.plan ||
                o.brand ||
                o.action ||
                (o.cents != null ? money(o.cents) : o.offer_id ? 'Oferta ' + o.offer_id : '—')}
              {(o.similar || o.duplicates > 0) && (
                <small className="error">Posible duplicado {o.similar}</small>
              )}
            </span>
            <span role="cell">
              {o.state ||
                o.qty ||
                (o.archived
                  ? 'Archivado'
                  : o.active != null
                    ? o.active
                      ? 'Activo'
                      : 'Suspendido'
                    : o.resolved != null
                      ? o.resolved
                        ? 'Resuelto'
                        : 'Abierto'
                      : o.capacity
                        ? o.capacity + ' plazas'
                        : '—')}
            </span>
            <div role="cell" className="row">
              <button
                className="link"
                aria-expanded={detail === o.id}
                onClick={() => open(detail === o.id ? 0 : o.id)}
              >
                Detalle
              </button>
              {!['misses', 'requests', 'audit_logs'].includes(view) &&
                !(view === 'subscriptions' && o.state !== 'Pendiente') && (
                  <button className="outline" onClick={() => edit(o)}>
                    Revisar
                  </button>
                )}
            </div>
          </div>
          {detail === o.id && (
            <div className="recordDetails" role="row">
              <div role="cell">
                <button className="link" onClick={() => open(0)}>
                  Cerrar detalle ×
                </button>
                {Object.entries(o)
                  .filter(([k, v]) => k !== 'total' && k !== 'photos' && v !== null && v !== '')
                  .map(([k, v]) => (
                    <div key={k}>
                      <small>{labels[k] || k}</small>
                      {render(k, v)}
                    </div>
                  ))}
                {o.photos && JSON.parse(o.photos).map((src) => <Photo key={src} src={src} alt={o.name} />)}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
