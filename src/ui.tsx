import React, { useState, useEffect, createContext, useContext, useRef } from 'react'
import { ArrowRight, Heart, Search, ChevronRight, ChevronLeft, X } from 'lucide-react'
export type Row = Record<string, any>
export const Context = createContext<any>(null),
  useApp = () => useContext(Context)
export const money = (n: number) => 'S/ ' + (n / 100).toFixed(2)
export const date = (s: string) =>
  s
    ? new Date(s).toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—'
export const send = async (path: string, body?: any) => {
  const form = body instanceof FormData
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-cerca': '1',
      ...(!form && body ? { 'Content-Type': 'application/json' } : {}),
      ...(path.startsWith('business') && sessionStorage.org ? { 'x-org': sessionStorage.org } : {}),
    },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
    cache: 'no-store',
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  return data
}
export const url = (q: string) => '/explorar?q=' + encodeURIComponent(q)
export const nav = (to: string) => location.assign(to)
export function useData(path: string) {
  const [state, set] = useState<any>({})
  useEffect(() => {
    let active = true
    if (path)
      send(path)
        .then((data) => active && set({ data, path }))
        .catch((e) => active && set({ error: e.message, path }))
    return () => {
      active = false
    }
  }, [path])
  return state.path === path ? state : {}
}
export function Loading({ error }: any) {
  return (
    <p role="status" className={error ? 'empty' : 'skeleton'}>
      {error || 'Cargando…'} {error && <button onClick={() => location.reload()}>Reintentar</button>}
    </p>
  )
}
export function Modal({ title, close, children }: any) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <div className="between">
        <h2>{title}</h2>
        <button aria-label="Cerrar" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Finder({ initial = '', store = 0 }) {
  const [q, set] = useState(initial),
    [list, update] = useState<Row[]>([]),
    [index, select] = useState(-1),
    [focus, show] = useState(false),
    [busy, wait] = useState(false),
    [failed, fail] = useState(false)
  const { recent, categories } = useApp()
  const prefix = store ? '/comercio/' + store + '?q=' : '/explorar?q='
  useEffect(() => {
    select(-1)
    fail(false)
    wait(!!q.trim() && focus)
    update(
      !q.trim() && focus
        ? [
            ...recent.slice(0, 3).map((r, i) => ({ id: 'r' + i, name: r.term, hint: 'Reciente' })),
            ...(!store
              ? categories
                  .slice(0, 4)
                  .map((c) => ({ ...c, hint: 'Categoría', path: '/explorar?category=' + c.id }))
              : []),
          ]
        : [],
    )
    let alive = true
    const t = setTimeout(() => {
      if (q.trim() && focus)
        send('products?suggest=1&size=5' + (store ? '&store=' + store : '') + '&q=' + encodeURIComponent(q))
          .then(
            (d) =>
              alive && update(d.suggestion ? [{ id: 0, name: d.suggestion, suggestion: true }] : d.items),
          )
          .catch(() => alive && fail(true))
          .finally(() => alive && wait(false))
    }, 220)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [q, focus])
  return (
    <form
      role="search"
      className="finder"
      onSubmit={(e) => {
        e.preventDefault()
        nav(list[index]?.path || prefix + encodeURIComponent(list[index]?.name || q))
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
    >
      <Search size={23} />
      <input
        type="search"
        maxLength={100}
        aria-label="Buscar productos"
        autoComplete="off"
        role="combobox"
        aria-expanded={!!list.length}
        aria-autocomplete="list"
        aria-controls={list.length ? 'suggestions' : undefined}
        aria-activedescendant={index >= 0 ? 'opt' + index : undefined}
        value={q}
        placeholder="Busca un producto o marca"
        onChange={(e) => {
          set(e.target.value)
          show(true)
        }}
        onFocus={() => show(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') show(false)
          if (list.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault()
            select(
              ((index === -1 && e.key === 'ArrowUp' ? 0 : index) +
                (e.key === 'ArrowDown' ? 1 : -1) +
                list.length) %
                list.length,
            )
          }
        }}
      />
      <button className="btn">
        Buscar <ArrowRight size={18} />
      </button>
      {focus && q.trim() && !list.length && (
        <div role="status" className="finding">
          {busy
            ? 'Buscando…'
            : failed
              ? 'No se pudieron cargar las sugerencias.'
              : 'Sin sugerencias. Pulsa Buscar para solicitar el producto.'}
        </div>
      )}
      {!!list.length && (
        <div role="listbox" id="suggestions">
          {list.map((p, i) => (
            <a
              role="option"
              id={'opt' + i}
              aria-selected={index === i}
              key={p.id}
              href={p.path || prefix + encodeURIComponent(p.name)}
            >
              {p.picture && <img alt="" src={p.picture} />}
              <div>
                {p.suggestion ? '¿Quisiste decir ' + p.name + '?' : p.name}
                {p.hint ? (
                  <small>{p.hint}</small>
                ) : (
                  !p.suggestion && (
                    <small>
                      {p.category} · {p.stores} local(es){' '}
                      {p.price ? '· Desde ' + money(p.price) : '· Agotado'}
                    </small>
                  )
                )}
              </div>
              <ArrowRight size={17} />
            </a>
          ))}
        </div>
      )}
    </form>
  )
}
export function Save({ id, store = false }: any) {
  const { saved, toggle } = useApp(),
    key = (store ? 's' : 'p') + id,
    active = saved.includes(key)
  return (
    <button
      className="heart"
      aria-pressed={active}
      aria-label={active ? 'Quitar de favoritos' : 'Guardar en favoritos'}
      onClick={() => toggle(key)}
    >
      <Heart size={20} fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Photo({ src, alt }: any) {
  return src ? <img loading="lazy" src={src} alt={alt} /> : <span className="empty">Sin fotografía</span>
}
export function Grid({ items }: any) {
  return (
    <div className="grid">
      {items.map((p) => (
        <article className="card" key={p.id}>
          <a
            href={'/producto/' + p.id}
            onClick={() => history.replaceState({ ...history.state, cpScroll: scrollY }, '')}
          >
            <div className="photo">
              <Photo src={p.picture} alt={p.name} />
            </div>
            <small>
              {p.category} {p.brand && ' · ' + p.brand}
            </small>
            <h3>{p.name}</h3>
            <div className="price">
              {p.price ? (
                <>
                  <small>Desde </small>
                  {money(p.price)}
                </>
              ) : (
                'Agotado'
              )}
            </div>
            <span className="link">
              {p.stores} comercio{p.stores > 1 ? 's' : ''} · Comparar <ArrowRight size={16} />
            </span>
            {p.price ? (
              <small className={p.available ? 'confirmed' : 'checkStock'}>
                {p.available ? 'Disponible según comercio' : 'Por confirmar'}
              </small>
            ) : null}
          </a>
          <Save id={p.id} />
        </article>
      ))}
    </div>
  )
}
export function Pager({ page, total, size = 12, go }: any) {
  return total > size || page > 1 ? (
    <div className="row pager">
      <button aria-label="Anterior" disabled={page <= 1} onClick={() => go(page - 1)}>
        <ChevronLeft />
      </button>
      Página {page} de {Math.max(page, Math.ceil(total / size))}
      <button aria-label="Siguiente" disabled={page * size >= total} onClick={() => go(page + 1)}>
        <ChevronRight />
      </button>
    </div>
  ) : null
}
export function Field({ label, name, type = 'text', value, required = true, options, ...props }: any) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} required={required} defaultValue={value} {...props}>
          {options.map((o) => (
            <option key={o.id ?? o} value={o.id ?? o}>
              {o.name ?? o}
            </option>
          ))}
        </select>
      ) : type === 'textarea' ? (
        <textarea name={name} required={required} defaultValue={value} {...props} />
      ) : (
        <input type={type} name={name} required={required} defaultValue={value} {...props} />
      )}
    </label>
  )
}
export function Form({ submit, children, button = 'Guardar', wide = false }: any) {
  const [error, set] = useState(''),
    [busy, wait] = useState(false)
  return (
    <form
      className={wide ? 'form wide' : 'form'}
      onSubmit={async (e) => {
        e.preventDefault()
        const el = e.currentTarget
        wait(true)
        set('')
        try {
          await submit(Object.fromEntries(new FormData(el)), el)
        } catch (err: any) {
          set(err.message)
        } finally {
          wait(false)
        }
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {busy ? 'Guardando…' : button}
      </button>
    </form>
  )
}
export function Heading({ title, to, text = 'Ver todos' }: any) {
  return (
    <div className="between heading">
      <h2>{title}</h2>
      {to && (
        <a className="link" href={to}>
          {text} <ArrowRight size={18} />
        </a>
      )}
    </div>
  )
}
export function Status({ value }: any) {
  return (
    <span className={'status ' + (value === 'Disponible' ? 'good' : value === 'Agotado' ? 'bad' : '')}>
      {value === 'Disponible' ? 'Disponible según comercio' : value}
    </span>
  )
}
export const statuses = ['Disponible', 'Por confirmar', 'Agotado']
export const zones = {
  'Puno, centro': [-15.8402, -70.0219],
  'UNA Puno': [-15.824, -70.016],
  'Puerto de Puno': [-15.835, -70.012],
  Bellavista: [-15.832, -70.022],
}
