import React, { useState, useEffect, lazy, Suspense, useRef } from 'react'
import { MapPin, Map as MapIcon, List, ArrowUpRight, X } from 'lucide-react'
import { useData, useApp, Loading, statuses } from './ui'
const center = [-15.8402, -70.0219]
const Canvas = lazy(() => import('./mapview'))
export default function MapView(props: any) {
  return (
    <Suspense
      fallback={
        <div className="mapCanvas">
          <Loading />
        </div>
      }
    >
      <Canvas {...props} />
    </Suspense>
  )
}
export function storefront(s, demo) {
  return (
    JSON.parse(s.photos || '[]')[0] ||
    (demo && s.id <= 10 ? '/editorial/' + (s.id === 10 ? 'grupo3' : 'local' + s.id) + '.webp' : '')
  )
}

export function Explorer() {
  const { stores, categories, coords, zone, open, demo } = useApp()
  const [small, resize] = useState(matchMedia('(max-width:700px)').matches)
  useEffect(() => {
    const mq = matchMedia('(max-width:700px)')
    const listener = () => resize(mq.matches)
    mq.addEventListener('change', listener)
    return () => mq.removeEventListener('change', listener)
  }, [])
  const [category, cat] = useState(''),
    [status, stock] = useState(''),
    [km, setKm] = useState(''),
    [selected, choose] = useState(0),
    [mobile, isMap] = useState(false)
  const f = new URLSearchParams({ lat: coords[0], lng: coords[1] })
  if (category) f.set('category', category)
  if (status) f.set('status', status)
  if (km) f.set('km', km)
  const { data, error } = useData('nearby?' + f)
  const rows = (data || []).map((o) => ({ ...stores.find((s) => s.id === o.id), ...o })).filter((o) => o.name)
  const finger = useRef(0)
  const current = rows.find((o) => o.id === selected)
  function pick(id) {
    choose(id)
    document.getElementById('shop' + id)?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className="explorer">
      <div className="between">
        <div>
          <span className="kicker">Directorio local{demo ? ' · Comercios ficticios' : ''}</span>
          <h1>Comercios cerca de ti</h1>
        </div>
        <button className="outline" onClick={() => open('zone')}>
          <MapPin size={17} />
          {zone}
        </button>
      </div>
      <div className="mapFilters">
        <select
          aria-label="Categoría de comercio"
          value={category}
          onChange={(e) => {
            cat(e.target.value)
            choose(0)
          }}
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Disponibilidad"
          value={status}
          onChange={(e) => {
            stock(e.target.value)
            choose(0)
          }}
        >
          <option value="">Cualquier disponibilidad</option>
          {statuses.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Radio"
          value={km}
          onChange={(e) => {
            setKm(e.target.value)
            choose(0)
          }}
        >
          <option value="">Sin límite de distancia</option>
          {[0.5, 1, 2, 5, 10].map((v) => (
            <option key={v} value={v}>
              Hasta {v} km
            </option>
          ))}
        </select>
        <button className="btn switchMap" onClick={() => isMap(!mobile)}>
          {mobile ? (
            <>
              <List size={17} /> Lista
            </>
          ) : (
            <>
              <MapIcon size={17} /> Mapa
            </>
          )}
        </button>
      </div>
      {!data ? (
        <Loading error={error} />
      ) : !rows.length ? (
        <p role="status">Sin locales para esos filtros. Amplía el radio o cambia la categoría.</p>
      ) : (
        <div className={'splitMap ' + (mobile ? 'showMap' : '')}>
          <div className="shopList">
            <small>
              {rows.length} {rows.length === 1 ? 'local' : 'locales'} · Por distancia aproximada
            </small>
            {rows.map((s, i) => (
              <article key={s.id} id={'shop' + s.id} className={s.id === selected ? 'picked' : ''}>
                <button
                  onClick={() => {
                    choose(s.id)
                    if (small) isMap(true)
                  }}
                  aria-pressed={s.id === selected}
                >
                  {storefront(s, demo) && <img src={storefront(s, demo)} alt="" />}
                  <div>
                    <strong>
                      {i + 1}. {s.name}
                    </strong>
                    <small>{s.categories || s.sector}</small>
                    <small>{s.address}</small>
                    <small>
                      {s.listings} publicaciones · {s.available} disponibles
                    </small>
                  </div>
                  <b>{s.km.toFixed(2)} km</b>
                </button>
                <a className="link" href={'/comercio/' + s.id}>
                  Ver comercio <ArrowUpRight size={15} />
                </a>
              </article>
            ))}
          </div>
          <div>
            {(!small || mobile) && <MapView rows={rows} radius={km} selected={selected} onPick={pick} />}
            {current && (
              <div
                className="mapInfo between"
                key={current.id}
                onTouchStart={(e) => (finger.current = e.touches[0].clientY)}
                onTouchEnd={(e) => {
                  if (e.changedTouches[0].clientY - finger.current > 65) choose(0)
                }}
              >
                <button className="dismiss" aria-label="Cerrar detalle del local" onClick={() => choose(0)}>
                  <X size={18} />
                </button>
                {storefront(current, demo) && <img src={storefront(current, demo)} alt="" />}
                <div>
                  <h3>{current.name}</h3>
                  {current.address} · {current.hours}
                  <small>
                    {current.km.toFixed(2)} km · {current.available} disponibles
                  </small>
                </div>
                <a className="link" href={'/comercio/' + current.id}>
                  Ver catálogo →
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
export function Picker({ s }: any) {
  const [point, setPoint] = useState<number[]>(s.lat != null ? [+s.lat, +s.lng] : [center[0], center[1]])
  const [draft, write] = useState(point.map(String))
  function move(pair: number[]) {
    setPoint(pair)
    write(pair.map(String))
  }
  return (
    <div className="picker">
      <MapView point={point} onMove={move} />
      <div className="pair">
        {['lat', 'lng'].map((k, i) => (
          <label key={k}>
            {i ? 'Longitud' : 'Latitud'}
            <input
              type="number"
              name={k}
              required
              step="any"
              min={i ? -180 : -85}
              max={i ? 180 : 85}
              value={draft[i]}
              onChange={(e) => {
                const v = e.target.valueAsNumber
                write(draft.map((x, j) => (i === j ? e.target.value : x)))
                if (Number.isFinite(v) && e.target.validity.valid)
                  setPoint(point.map((x, j) => (i === j ? v : x)))
              }}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
export function Compare({ offers, children }: any) {
  const [sort, order] = useState('price'),
    [selected, choose] = useState<number[]>([]),
    [only, filter] = useState(false),
    [map, show] = useState(false),
    [focus, pick] = useState(0)
  const list = offers
    .filter((o) => !only || selected.includes(o.id))
    .sort(
      (a, b) =>
        ({
          price: a.cents - b.cents,
          km: a.km - b.km,
          status: statuses.indexOf(a.status) - statuses.indexOf(b.status),
          date: Date.parse(b.checked_at) - Date.parse(a.checked_at),
        })[sort],
    )
  const eligible = list.filter((o) => o.status === 'Disponible')
  const min = Math.min(...eligible.map((o) => o.cents)),
    near = Math.min(...eligible.map((o) => o.km))
  const chosen = list.find((o) => o.id === focus)
  return (
    <>
      <div className="between compareTools">
        <select aria-label="Ordenar ofertas" value={sort} onChange={(e) => order(e.target.value)}>
          <option value="price">Menor precio</option>
          <option value="km">Menor distancia</option>
          <option value="status">Disponibilidad</option>
          <option value="date">Última actualización</option>
        </select>
        <button className="outline" disabled={selected.length < 2} onClick={() => filter(!only)}>
          {only ? 'Ver todas' : 'Comparar selección (' + selected.length + ')'}
        </button>
        <button className="btn" onClick={() => show(!map)}>
          <MapIcon size={17} />
          {map ? 'Volver a la lista' : 'Ver en mapa'}
        </button>
      </div>
      {map && (
        <>
          <MapView rows={list} selected={focus} onPick={pick} />
          {chosen && <div className="mapInfo">{children(chosen)}</div>}
        </>
      )}
      <p className="legend">
        Selecciona dos o más opciones para compararlas. Las etiquetas de precio y cercanía consideran solo las
        ofertas disponibles según el comercio.
      </p>
      <div className="offerHead" aria-hidden="true">
        <span>Comercio y ubicación</span>
        <span>Precio</span>
        <span>Disponibilidad</span>
        <span>Contacto</span>
      </div>
      {list.map((o) => (
        <div
          className={
            'comparison' +
            (selected.includes(o.id) ? ' chosen' : '') +
            (focus === o.id && map ? ' located' : '')
          }
          key={o.id}
        >
          <div className="row">
            <label>
              <input
                type="checkbox"
                checked={selected.includes(o.id)}
                aria-label={'Comparar ' + o.name}
                onChange={(e) => {
                  choose(e.target.checked ? [...selected, o.id] : selected.filter((id) => id !== o.id))
                  filter(false)
                }}
              />{' '}
              Comparar
            </label>
            {o.status === 'Disponible' && o.cents === min && <b>Menor precio disponible</b>}
            {o.status === 'Disponible' && o.km === near && <b>Más cerca con disponibilidad</b>}
            {map && (
              <button
                className="link"
                onClick={() => {
                  pick(o.id)
                  document.querySelector('.mapShell')?.scrollIntoView({ block: 'center' })
                }}
              >
                Ubicar en mapa
              </button>
            )}
          </div>
          {children(o)}
        </div>
      ))}
    </>
  )
}
