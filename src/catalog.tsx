import { TechFilters, Specs, Highlights } from './technical'
import './technical.css'
import MapView, { Compare, storefront } from './maps'
import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  MapPin,
  MessageCircle,
  Store,
  Plus,
  Check,
  Navigation,
} from 'lucide-react'
import {
  send,
  url,
  nav,
  useData,
  useApp,
  Loading,
  Modal,
  Finder,
  Save,
  Photo,
  Grid,
  Pager,
  Field,
  Form,
  Heading,
  Status,
  statuses,
  money,
  date,
} from './ui'
function Shelf({ title, query }: any) {
  const anchor = React.useRef<HTMLDivElement>(null)
  const [ready, load] = useState(query.includes('featured') || !('IntersectionObserver' in window))
  useEffect(() => {
    if (ready || !anchor.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) load(true)
      },
      { rootMargin: '450px' },
    )
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [ready])
  const { data, error } = useData(ready ? 'products?size=4&' + query : '')
  if (!ready) return <div className="pendingShelf" ref={anchor} aria-hidden="true" />
  if (!data)
    return (
      <div className="pendingShelf">
        <Loading error={error} />
      </div>
    )
  return data.items.length ? (
    <section className={query.includes('recent') ? 'strip' : query.includes('max=') ? 'savings' : ''}>
      <Heading title={title} to={'/explorar?' + query} />
      <Grid items={data.items} />
    </section>
  ) : null
}
export function Stores({ items }: any) {
  const { demo } = useApp()
  return (
    <div className="stores">
      {items.map((s) => (
        <article key={s.id}>
          <a href={'/comercio/' + s.id}>
            {storefront(s, demo) ? <Photo src={storefront(s, demo)} alt={s.name} /> : <Store />}
            <div>
              <h3>{s.name}</h3>
              <small>{s.sector}</small>
              <p>{s.address}</p>
            </div>
          </a>
          <Save id={s.id} store />
        </article>
      ))}
    </div>
  )
}
export function Home() {
  const { categories, stores, demo, zone, open, coords } = useApp()
  const { data: around } = useData('nearby?lat=' + coords[0] + '&lng=' + coords[1])
  const nearby = (around || [])
    .slice(0, 3)
    .map((o) => ({ ...stores.find((s) => s.id === o.id), ...o }))
    .filter((s) => s.name)
  return (
    <>
      <div className="hero" id="buscar">
        <picture>
          <source media="(max-width:700px)" srcSet="/editorial/mesaMovil.webp" />
          <img
            fetchPriority="high"
            alt=""
            src="/editorial/mesa1600.webp"
            srcSet="/editorial/mesa840.webp 840w, /editorial/mesa1600.webp 1600w, /editorial/mesa2048.webp 2048w"
            sizes="100vw"
          />
        </picture>
        <div className="copy">
          <button className="kicker" onClick={() => open('zone')}>
            <MapPin size={16} />
            {zone}
          </button>
          <h1>
            Todo está <em>más cerca.</em>
          </h1>
          <p>Encuentra productos en Puno, compara precios y descubre qué comercios los tienen disponibles.</p>
          <Finder />
          <div className="ideas">
            Prueba con{' '}
            {['Cable HDMI', 'Audífonos', 'Cuaderno'].map((q) => (
              <a key={q} href={url(q)}>
                {q}
              </a>
            ))}
          </div>
        </div>
      </div>
      <div className="wrap home">
        <section id="categorias">
          <Heading title="Explora por categoría" to="/explorar" text="Todo el catálogo" />
          <div className="stories">
            {[[1, 2, 3], [4, 6], [5], [8, 7]].map((ids, i) => {
              const group = ids.map((id) => categories.find((c) => c.id === id)).filter(Boolean)
              if (!group.length) return null
              const path = '/explorar?category=' + group[0].id
              return (
                <div key={i}>
                  <a className="story" href={path}>
                    <img alt="" loading="lazy" src={'/editorial/grupo' + [0, 2, 1, 3][i] + '.webp'} />
                    <h3>
                      {group[0].name} <ArrowUpRight size={21} />
                    </h3>
                  </a>
                  {group.length > 1 && (
                    <div className="subs">
                      {group.slice(1).map((c) => (
                        <a key={c.id} href={'/explorar?category=' + c.id}>
                          {c.name}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="row">
            {categories
              .filter((c) => c.id > 8)
              .map((c) => (
                <a className="link" key={c.id} href={'/explorar?category=' + c.id}>
                  {c.name}
                </a>
              ))}
          </div>
          {demo && (
            <small className="sample">
              Catálogo de muestra · Comercios ficticios e imágenes ilustrativas generadas con IA.
            </small>
          )}
        </section>
        {stores.some((s) => s.promo) && (
          <section className="promos">
            <h2>Promociones de los comercios</h2>
            {stores
              .filter((s) => s.promo)
              .map((s) => (
                <a key={s.id} href={'/comercio/' + s.id}>
                  <strong>{s.name}</strong> {s.promo} <ArrowRight size={17} />
                </a>
              ))}
          </section>
        )}
        <Shelf title="Productos destacados" query="sort=featured" />

        <section className="street">
          <div>
            <span className="kicker">En tu zona</span>
            <h2>De la búsqueda al mostrador.</h2>
            <p>
              Explora los locales desde {zone}. Compara la distancia en línea recta y consulta sus horarios.
            </p>
            <a href="/comercios" className="btn">
              <MapPin size={18} /> Abrir mapa de comercios <ArrowUpRight size={16} />
            </a>
            {demo && <small>Puntos ficticios de demostración</small>}
          </div>
          <div>
            {nearby.map((s, i) => (
              <a key={s.id} href={'/comercio/' + s.id}>
                {storefront(s, demo) && <Photo src={storefront(s, demo)} alt="" />}
                <div>
                  <h3>{s.name}</h3>
                  <small>{s.sector}</small>
                </div>
                <b>{s.km.toFixed(2)} km</b>
                <ArrowUpRight size={18} />
              </a>
            ))}
          </div>
        </section>
        <Shelf title="Por S/ 10 o menos" query="max=10&sort=asc" />
        <Shelf title="Explora tecnología" query="category=1" />
        <Shelf title="Actualizados recientemente" query="sort=recent" />
        <section id="como">
          <h2>Cómo funciona CercaPuno</h2>
          <div className="steps">
            {[
              ['Busca un producto', 'Escribe el nombre o explora una categoría.'],
              ['Compara las ofertas', 'Revisa precios, distancia y cuándo se actualizó cada publicación.'],
              ['Consulta al comercio', 'Confirma la disponibilidad por WhatsApp antes de salir.'],
            ].map(([t, d], i) => (
              <div key={t}>
                <b>0{i + 1}</b>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="banner">
          <img loading="lazy" src="/editorial/mostrador1600.webp" alt="" />
          <div>
            <span className="kicker">CercaPuno Negocios</span>
            <h2>Abre tu local a más búsquedas.</h2>
            <p>Publica tu catálogo, actualiza las existencias y recibe consultas directas.</p>
            <a className="btn" href="/negocios">
              Conoce los planes <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
      </div>
    </>
  )
}
const qs = new URLSearchParams(location.search)
export function Catalog({ store }: any) {
  const { categories, stores, facets, coords, zone, open, demo } = useApp()
  const [visible, show] = useState(false),
    [requested, set] = useState(false)
  const [params, change] = useState(() => new URLSearchParams(location.search))
  let search = new URLSearchParams(params)
  if (store) search.set('store', store.id)
  search.set('lat', coords[0])
  search.set('lng', coords[1])
  const q = params.get('q') || '',
    page = Number(params.get('page') || 1)
  const { data, error } = useData('products?' + search)
  useEffect(() => {
    if (q) send('search', { q }).catch(() => {})
  }, [q])
  const panel = React.useRef<HTMLElement>(null)
  useEffect(() => {
    if (data && history.state?.cpScroll) {
      const y = history.state.cpScroll
      requestAnimationFrame(() => window.scrollTo(0, y))
    }
  }, [data])
  useEffect(() => {
    if (!visible || !matchMedia('(max-width: 850px)').matches) return
    const origin = document.activeElement as HTMLElement
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) show(false)
      if (e.key === 'Tab' && !document.querySelector('dialog[open]')) {
        const nodes = panel.current?.querySelectorAll<HTMLElement>('button,select,input')
        if (!nodes?.length) return
        const first = nodes[0],
          last = nodes[nodes.length - 1]
        if (document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        }
      }
    }
    panel.current?.querySelector('button')?.focus()
    document.body.style.overflow = 'hidden'
    addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      removeEventListener('keydown', onKey)
      origin?.focus({ preventScroll: true })
    }
  }, [visible])
  function apply(obj: any, reset = false) {
    const next = new URLSearchParams(reset ? '' : params)
    next.delete('page')
    if ('category' in obj || 'sub' in obj || 'family' in obj) {
      for (const key of Array.from(next.keys())) if (key.startsWith('attr_')) next.delete(key)
      if (!('family' in obj)) next.delete('family')
    }
    for (const [k, v] of Object.entries(obj)) v ? next.set(k, String(v)) : next.delete(k)
    history.pushState({}, '', location.pathname + '?' + next)
    change(next)
    show(false)
    window.scrollTo(0, 0)
  }
  const options = (key: string, values: any[], label: string) => (
    <Field
      name={key}
      label={label}
      required={false}
      options={[{ id: '', name: 'Todas las opciones' }, ...values]}
      value={params.get(key) || ''}
    />
  )
  const { data: active } = useData(params.get('family') ? 'spec-filters?family=' + params.get('family') : '')
  const unique = (k: string) => Array.from(new Set(facets.map((f) => f[k]).filter(Boolean))).sort()
  const count = Array.from(params.keys()).filter((k) => !['q', 'sort', 'page'].includes(k)).length
  return (
    <>
      <div className="catalogTitle between">
        <h1>{store ? 'Catálogo' : q ? 'Resultados para “' + q + '”' : 'Explora productos'}</h1>
        <Finder initial={q} store={store?.id} />
      </div>
      {demo && <small className="sample">Productos de muestra · Imágenes ilustrativas con IA</small>}
      <div className="toolbar between">
        <button
          onClick={() => show(!visible)}
          aria-expanded={matchMedia('(max-width:850px)').matches ? visible : !visible}
        >
          <SlidersHorizontal size={18} /> Filtros {count || ''}
        </button>
        <span>{data && data.total + (data.total === 1 ? ' producto' : ' productos')}</span>
        <select
          aria-label="Ordenar por"
          value={params.get('sort') || 'relevance'}
          onChange={(e) => apply({ sort: e.target.value })}
        >
          {Object.entries({
            relevance: 'Relevancia',
            asc: 'Menor precio',
            desc: 'Mayor precio',
            near: 'Cercanía',
            recent: 'Más recientes',
            featured: 'Destacados',
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="chips">
        {Array.from(params.entries())
          .filter(([k]) => !['q', 'sort', 'page'].includes(k))
          .map(([k, v]) => (
            <button key={k} onClick={() => apply({ [k]: '' })}>
              {{ min: 'Desde S/ ', max: 'Hasta S/ ', km: 'Radio en km · ' }[k]}
              {k === 'category'
                ? categories.find((c) => c.id === +v)?.name
                : k === 'store'
                  ? stores.find((s) => s.id === +v)?.name
                  : k === 'family'
                    ? active?.types.find((t) => t.id === +v)?.name || 'Tipo'
                    : k.startsWith('attr_')
                      ? active?.filters.find((t) => 'attr_' + t.id === k)?.options.find((o) => o.id === v)
                          ?.name || v
                      : v}{' '}
              <span>×</span>
            </button>
          ))}
      </div>
      {data?.suggestion && (
        <p>
          ¿Quisiste decir{' '}
          <a className="link" href={url(data.suggestion)}>
            {data.suggestion}
          </a>
          ?
        </p>
      )}
      <div className={'listing ' + (visible ? 'flip' : '')}>
        {visible && (
          <button
            className="scrim"
            aria-label="Descartar filtros"
            tabIndex={-1}
            onClick={() => show(false)}
          />
        )}
        <aside ref={panel} key={params.toString()} aria-label="Filtros de catálogo">
          <button className="closeFilter" onClick={() => show(false)}>
            Cerrar filtros ×
          </button>
          <button className="link" onClick={() => apply({ q }, true)}>
            Limpiar filtros
          </button>
          <Form submit={(v) => apply(v)} button="Aplicar filtros">
            <TechFilters params={params} store={store} />
            <div className="pair">
              {['min', 'max'].map((k, i) => (
                <Field
                  key={k}
                  name={k}
                  label={i ? 'Máx. S/' : 'Mín. S/'}
                  type="number"
                  min="0"
                  step=".01"
                  value={params.get(k) || ''}
                  required={false}
                />
              ))}
            </div>
            {options('status', statuses, 'Disponibilidad')}
            {options('brand', unique('brand'), 'Marca')}
            {!store && options('store', stores, 'Comercio')}
            <Field
              label="Radio en línea recta (km)"
              type="number"
              step="0.1"
              min="0"
              name="km"
              value={params.get('km') || ''}
              required={false}
            />
            <button type="button" onClick={() => open('zone')}>
              <MapPin size={16} /> {zone}
            </button>
          </Form>
        </aside>
        <div>
          {!data ? (
            <Loading error={error} />
          ) : data.items.length ? (
            <>
              {data.offers ? (
                <div className="single">
                  <Grid items={data.items} />
                  <div>
                    <h2>Ofertas en Puno</h2>
                    <p>Distancia en línea recta desde {zone}.</p>
                    {data.offers.map((o) => (
                      <article key={o.id} className="summaryOffer">
                        <div className="between">
                          <a href={'/comercio/' + o.id}>
                            <h3>{o.name}</h3>
                          </a>
                          <h3>{money(o.cents)}</h3>
                        </div>
                        <Status value={o.status} />
                        <small>
                          {o.km.toFixed(2)} km · Actualizado {date(o.checked_at)}
                        </small>
                      </article>
                    ))}
                    <a className="btn" href={'/producto/' + data.items[0].id}>
                      Ver ficha y contactar <ArrowRight size={17} />
                    </a>
                  </div>
                </div>
              ) : (
                <Grid items={data.items} />
              )}
              <Pager page={page} total={data.total} go={(page) => apply({ page })} />
            </>
          ) : (
            <div className="empty">
              <h2>No encontramos coincidencias</h2>
              <p>Prueba con menos palabras o con el nombre de la categoría.</p>
              <div className="row">
                <button className="link" onClick={() => apply({ q }, true)}>
                  Quitar filtros
                </button>
                <a href="/explorar">Ver catálogo</a>
                {q && <a href={url(q.split(' ')[0].slice(0, 5))}>Buscar «{q.split(' ')[0].slice(0, 5)}»</a>}
              </div>
              <Form
                button={requested ? 'Solicitud registrada' : 'Solicitar producto'}
                submit={async (v) => {
                  await send('requests', v)
                  set(true)
                }}
              >
                <Field
                  label="Producto que falta, sin datos personales"
                  name="term"
                  maxLength={100}
                  value={q}
                />
              </Form>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
function RouteLink({ s }: any) {
  const { demo } = useApp()
  return demo ? (
    <span className="muted">
      <MapPin size={16} />
      {s.address} · ficticio
    </span>
  ) : (
    <a
      className="link"
      rel="noreferrer"
      target="_blank"
      href={'https://www.google.com/maps/dir/?api=1&destination=' + s.lat + ',' + s.lng}
    >
      <Navigation size={16} />
      {s.address}
    </a>
  )
}
export function StorePage({ id }: any) {
  const { stores } = useApp(),
    s = stores.find((s) => s.id === id)
  const [shared, share] = useState(false)
  const [preview, toggle] = useState(false)
  const { demo, coords } = useApp()
  const { data: near } = useData('nearby?lat=' + coords[0] + '&lng=' + coords[1])
  const area = near?.find((v) => v.id === id)
  const { data: collections } = useData('collections/' + id)
  useEffect(() => {
    if (s) send('events', { kind: 'comercio', store: id }).catch(() => {})
  }, [id])
  if (!s) return <p>Comercio no disponible.</p>
  return (
    <>
      {storefront(s, demo) && <img className="cover" src={storefront(s, demo)} alt={s.name} />}
      <div className="profileSplit">
        <div className="storepage">
          <small>
            {s.sector} · {demo ? 'Comercio ficticio · Imagen ilustrativa' : 'Perfil comercial'}
          </small>
          <div className="row">
            <h1>{s.name}</h1>
            <Save store id={id} />
          </div>
          <p>{s.description}</p>
          <p>{area?.categories}</p>
          <RouteLink s={s} />
          <p>
            {s.hours} {s.phone && ' · ' + s.phone}
          </p>
          <small>
            Actualizado {date(s.updated_at)} · {area?.km.toFixed(2)} km
          </small>
          {demo ? (
            <button className="outline" onClick={() => toggle(true)}>
              WhatsApp · Demo
            </button>
          ) : s.whatsapp ? (
            <a className="btn" href={'https://wa.me/' + s.whatsapp} rel="noreferrer" target="_blank">
              WhatsApp
            </a>
          ) : null}
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.origin + '/comercio/' + id)
                share(true)
              } catch {
                window.prompt('Copia el enlace', location.origin + '/comercio/' + id)
              }
            }}
          >
            {shared ? 'Enlace copiado' : 'Compartir perfil'}
          </button>
          {preview && (
            <Modal title="Consulta de demostración" close={() => toggle(false)}>
              <p>Hola, encontré {s.name} en CercaPuno. ¿Podrían confirmarme su horario de atención?</p>
              <button
                className="btn"
                onClick={() =>
                  navigator.clipboard.writeText(
                    'Hola, encontré ' +
                      s.name +
                      ' en CercaPuno. ¿Podrían confirmarme su horario de atención?',
                  )
                }
              >
                Copiar mensaje
              </button>
            </Modal>
          )}
          {s.promo && <strong>{s.promo}</strong>}
          <div className="row">
            {JSON.parse(s.photos || '[]')
              .slice(1)
              .map((src) => (
                <Photo key={src} src={src} alt={s.name} />
              ))}
          </div>
          <div className="row">
            {collections?.map((c) => (
              <a key={c.name} className="outline" href={'?collection=' + encodeURIComponent(c.name)}>
                {c.name}
              </a>
            ))}
          </div>
        </div>
        <MapView rows={[s]} selected={id} />
      </div>
      <Catalog store={s} />
    </>
  )
}
export function Detail({ id }: any) {
  const { coords, demo, stale, zone, open } = useApp()
  const { data: p, error } = useData('products/' + id + '?lat=' + coords[0] + '&lng=' + coords[1])
  const [zoom, enlarge] = useState(false)
  const [index, select] = useState(0),
    [contact, set] = useState<any>(null),
    [report, mark] = useState(0),
    [copied, done] = useState(false)
  useEffect(() => {
    if (p) send('events', { kind: 'producto', product: id }).catch(() => {})
  }, [!!p])
  if (!p) return <Loading error={error} />
  const prices = p.offers
    .filter((o) => o.status !== 'Agotado')
    .map((o) => o.cents)
    .sort((a, b) => a - b)
  const message = `Hola, encontré en CercaPuno el producto ${p.name}. ¿Podrían confirmarme su disponibilidad y precio?`
  return (
    <>
      <div className="crumb">
        <a href="/explorar">Explorar</a> / <a href={'/explorar?category=' + p.category_id}>{p.category}</a> /{' '}
        {p.name}
      </div>
      <div className="detail">
        <div>
          <div className="photo">
            {p.images[index] ? (
              <button className="zoomPhoto" aria-label="Ampliar fotografía" onClick={() => enlarge(true)}>
                <img fetchPriority="high" src={p.images[index]} alt={p.name} />
                <span>＋ Ampliar</span>
              </button>
            ) : (
              <span>Sin fotografía</span>
            )}
          </div>
          {zoom && (
            <Modal title={p.name} close={() => enlarge(false)}>
              <img className="enlarged" src={p.images[index]} alt={p.name} />
            </Modal>
          )}
          {demo && <small className="sample">Ficha de muestra · Imagen ilustrativa</small>}
          {p.images.length > 1 && (
            <div className="row thumbs">
              {p.images.map((src, i) => (
                <button key={src} aria-pressed={i === index} onClick={() => select(i)}>
                  <img src={src} alt={'Vista ' + (i + 1)} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <div className="between">
            <small>
              {p.category} / {p.sub}
            </small>
            <Save id={id} />
          </div>
          <h1>{p.name}</h1>
          <p className="productBrand">
            Marca · {p.brand || 'No especificado'}　Modelo · {p.model || 'No especificado'}
          </p>
          <small>Precio desde y rango por comercio</small>
          <h2>
            {prices.length
              ? money(prices[0]) + (prices.at(-1) !== prices[0] ? ' – ' + money(prices.at(-1)) : '')
              : 'Agotado'}
          </h2>
          <Highlights product={p} />
          <small>
            {p.offers.filter((o) => o.status === 'Disponible').length} con disponibilidad declarada ·{' '}
            {p.offers.filter((o) => o.status === 'Por confirmar').length} por confirmar
          </small>

          <p>
            {p.offers.length} {p.offers.length === 1 ? 'comercio' : 'comercios'} · Último cambio{' '}
            {date(
              p.offers
                .map((o) => o.checked_at)
                .sort()
                .at(-1),
            )}
          </p>
          <a className="btn" href="#ofertas">
            Comparar ofertas ({p.offers.length}) <ArrowRight size={18} />
          </a>
        </div>
      </div>
      <Specs p={p} />
      <section id="ofertas">
        <div className="between">
          <h2>Compara comercios</h2>
          <button className="link" onClick={() => open('zone')}>
            <MapPin size={17} />
            {zone}
          </button>
        </div>
        <p>
          Distancias aproximadas en línea recta. Confirma antes de salir. Tras {stale} h sin actualizar, la
          disponibilidad pasa a «Por confirmar».
        </p>
        <Compare offers={p.offers}>
          {(o) => (
            <article className="offer" key={o.id}>
              <div>
                <a href={'/comercio/' + o.id}>
                  <h3>
                    {o.name} <ArrowUpRight size={16} />
                  </h3>
                </a>
                <p>
                  {o.km.toFixed(2)} km · {o.hours}
                </p>
                <RouteLink s={o} />
              </div>
              <h3>{money(o.cents)}</h3>
              <div>
                <Status value={o.status} />
                <small>Actualizado {date(o.checked_at)}</small>
              </div>
              <div>
                {demo ? (
                  <button
                    className="outline"
                    onClick={() => {
                      set(o)
                      done(false)
                    }}
                  >
                    <MessageCircle size={18} /> WhatsApp · Demo
                  </button>
                ) : o.whatsapp ? (
                  <a
                    className="outline"
                    href={'https://wa.me/' + o.whatsapp + '?text=' + encodeURIComponent(message)}
                    onClick={() =>
                      send('events', { kind: 'contacto', store: o.id, product: id }).catch(() => {})
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Abrir WhatsApp
                  </a>
                ) : (
                  <span>{o.phone}</span>
                )}
                <button className="report" onClick={() => mark(o.offer_id)}>
                  Reportar oferta
                </button>
              </div>
            </article>
          )}
        </Compare>
      </section>
      <Related category={p.category_id} id={id} />
      {contact && (
        <Modal title={contact.name} close={() => set(null)}>
          <p>Vista previa de demostración. No se enviará ningún mensaje.</p>
          <blockquote>{message}</blockquote>
          <button
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText(message)
              done(true)
            }}
          >
            {copied ? 'Copiado' : 'Copiar mensaje'}
          </button>
        </Modal>
      )}
      {!!report && (
        <Modal title="Reportar oferta" close={() => mark(0)}>
          <Form
            submit={async (v) => {
              await send('reports', { ...v, id: report })
              mark(0)
              alert('Reporte registrado')
            }}
            button="Enviar reporte"
          >
            <Field label="Motivo" name="reason" maxLength={300} />
          </Form>
        </Modal>
      )}
    </>
  )
}
function Related({ category, id }: any) {
  const { data } = useData('products?size=5&category=' + category)
  const rows = data?.items.filter((o) => o.id !== id).slice(0, 4)
  return rows?.length ? (
    <section className="related">
      <Heading title="En la misma categoría" to={'/explorar?category=' + category} />
      <Grid items={rows} />
    </section>
  ) : null
}
export function Favorites() {
  const { saved, stores } = useApp()
  const ids = saved.filter((k) => k[0] === 'p').map((k) => k.slice(1)),
    page = Number(qs.get('page') || 1)
  const { data, error } = useData(ids.length ? 'saved?ids=' + ids.join(',') + '&page=' + page : '')
  return (
    <>
      <h1>Favoritos</h1>
      {!saved.length && (
        <div className="empty savedEmpty">
          <Store size={38} />
          <h2>Tu selección empieza aquí</h2>
          <p>Usa el corazón de un producto o comercio para guardarlo aquí.</p>
          <a className="btn" href="/explorar">
            Explorar productos <ArrowRight size={18} />
          </a>
        </div>
      )}
      <Stores items={stores.filter((s) => saved.includes('s' + s.id))} />
      {ids.length > 0 &&
        (data ? (
          <>
            <Grid items={data} />
            <Pager page={page} size={40} total={ids.length} go={(n) => nav('?page=' + n)} />
          </>
        ) : (
          <Loading error={error} />
        ))}
    </>
  )
}
