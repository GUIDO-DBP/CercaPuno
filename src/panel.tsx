import { Editor, extract, Quality } from './manage'
import { Picker } from './maps'
import { Batch, Bars, Records } from './operations'
import React, { useState } from 'react'
import {
  LayoutGrid,
  Package,
  Store,
  ChartNoAxesColumn,
  CreditCard,
  ShieldCheck,
  UserRound,
  ClipboardList,
  Folder,
  FileSearch,
  Plus,
  ArrowUpRight,
  Check,
  Upload,
  ChevronRight,
} from 'lucide-react'
import {
  Row,
  send,
  nav,
  useData,
  useApp,
  Loading,
  Modal,
  Photo,
  Pager,
  Field,
  Form,
  Heading,
  Status,
  statuses,
  money,
  date,
} from './ui'
import { Plans } from './main'
const params = new URLSearchParams(location.search)
const run = async (path: string, data: any) => {
  try {
    await send(path, data)
    sessionStorage.saved = 'Cambios guardados'
    location.reload()
  } catch (e: any) {
    alert(e.message)
  }
}
function Metrics({ data }: any) {
  return (
    <div className="metrics">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <small>{key}</small>
          <h2>{String(value)}</h2>
        </div>
      ))}
    </div>
  )
}
function Images({ initial = [], update }: any) {
  const [images, set] = useState<string[]>(initial),
    [msg, tell] = useState('')
  function save(list: string[]) {
    set(list)
    update(list)
  }
  return (
    <div>
      <label>
        Fotografías · hasta 5 MB por archivo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={images.length >= 5 || msg === 'Subiendo…'}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const form = new FormData()
            form.append('photo', file)
            tell('Subiendo…')
            try {
              const { url } = await send('business/upload', form)
              save([...images, url])
              tell('')
            } catch (e: any) {
              tell(e.message)
            }
          }}
        />
      </label>
      <span role="status">{msg}</span>
      <div className="row thumbs">
        {images.map((src, i) => (
          <button type="button" key={src} onClick={() => save(images.filter((s) => s !== src))}>
            <img src={src} alt="Foto" /> Quitar
          </button>
        ))}
      </div>
    </div>
  )
}
function StoreForm({ s, a }: any) {
  const [photos, set] = useState(JSON.parse(s.photos || '[]'))
  const { demo } = useApp()
  return (
    <Form
      wide
      button="Guardar local"
      submit={async (v) => {
        await send('business/store', { ...v, photos, id: s.id, authorized: !!v.authorized })
        location.reload()
      }}
    >
      {Object.entries({
        name: 'Nombre comercial',
        sector: 'Rubro',
        address: 'Dirección',
        hours: 'Horario',
        phone: 'Teléfono comercial',
        email: 'Correo de contacto',

        description: 'Descripción',
      }).map(([k, l]) => (
        <Field
          key={k}
          name={k}
          label={l}
          value={s[k]}
          {...(k === 'email'
            ? { type: 'email' }
            : k === 'phone'
              ? { pattern: '[0-9+ ]{7,20}' }
              : k === 'lat' || k === 'lng'
                ? { type: 'number', step: 'any', placeholder: k === 'lat' ? '-15.84' : '-70.02' }
                : {})}
        />
      ))}
      {!demo && (
        <>
          <Field
            name="whatsapp"
            label="WhatsApp con 51"
            required={false}
            pattern="519[0-9]{8}"
            value={s.whatsapp}
          />
          <label>
            <input type="checkbox" name="authorized" /> Autorizo publicar este WhatsApp comercial
          </label>
        </>
      )}
      {!!a.plan.level_no && (
        <Field name="promo" label="Promoción de perfil" required={false} value={s.promo} />
      )}
      <Picker s={s} />
      <Images initial={photos} update={set} />
      <small>Cambios de identidad, ubicación o WhatsApp requieren una nueva revisión.</small>
    </Form>
  )
}
function ProductForm({ a, item }: any) {
  const { categories } = useApp(),
    [photos, set] = useState(Array.isArray(item.photos) ? item.photos : item.photos?.split(',') || []),
    [term, search] = useState(''),
    [linked, link] = useState<Row | null>(null)
  const [message, tell] = useState('')
  const { data } = useData(term ? 'products?size=5&q=' + encodeURIComponent(term) : '')
  return (
    <>
      {!item.id && (
        <>
          <label>
            Buscar ficha existente
            <input placeholder="Nombre o modelo" value={term} onChange={(e) => search(e.target.value)} />
          </label>
          {data?.items.map((p) => (
            <p key={p.id}>
              <a target="_blank" rel="noreferrer" href={'/producto/' + p.id}>
                {p.name} · {p.brand} {p.model} ↗{' '}
              </a>
              <button className="link" onClick={() => link(p)}>
                Vincular
              </button>
            </p>
          ))}
          {linked ? (
            <p>
              Solo si la variante coincide con <b>{linked.name}</b>.{' '}
              <button className="link" onClick={() => link(null)}>
                Desvincular
              </button>
            </p>
          ) : (
            <h3>Crear una ficha nueva</h3>
          )}
        </>
      )}
      <Form
        wide
        button={item.id ? 'Guardar ficha' : 'Publicar oferta'}
        submit={async (v) => {
          await send('business/' + (item.id ? 'product' : 'add'), {
            ...extract(v),
            photos,
            draft_id: item.draft_id,
            id: item.product_id,
            product_id: linked?.id,
            cents: Math.round(+v.price * 100),
          })
          nav('/panel?v=productos')
        }}
      >
        {!linked && (
          <>
            <Editor item={item} />
            <Images initial={photos} update={set} />
          </>
        )}
        {!item.id && (
          <>
            <Field label="Establecimiento" name="store_id" options={a.stores} value={item.store_id} />
            <Field label="Precio S/" name="price" type="number" min="0.01" step=".01" value={item.price} />
            <Field label="Disponibilidad" name="stock" options={statuses} value={item.stock} />
            {!linked && (
              <div>
                <button
                  className="outline"
                  type="button"
                  onClick={async (e) => {
                    try {
                      const v = Object.fromEntries(new FormData(e.currentTarget.form!))
                      const draft = await send('business/draft', {
                        ...extract(v),
                        photos,
                        draft_id: item.draft_id,
                      })
                      sessionStorage.saved = 'Borrador guardado'
                      nav('?v=nuevo&draft=' + draft.id)
                    } catch (e: any) {
                      tell(e.message)
                    }
                  }}
                >
                  Guardar borrador
                </button>
                {message && <p role="alert">{message}</p>}
              </div>
            )}
          </>
        )}
      </Form>
    </>
  )
}
function Stock({ a }: any) {
  const [ids, set] = useState<number[]>([]),
    [q, search] = useState(''),
    [item, edit] = useState<Row | null>(null)
  const [stock, filter] = useState(''),
    [store, local] = useState('')
  const items = a.items.filter(
    (p) =>
      (!stock || p.status === stock) &&
      (!store || p.store_id === +store) &&
      (p.name + ' ' + p.brand + ' ' + p.sub).toLowerCase().includes(q.toLowerCase()),
  )
  const save = (changes) => run('business/edit', { changes })
  return (
    <>
      <div className="between">
        <input
          className="filter"
          aria-label="Buscar mis productos"
          placeholder="Buscar mis productos"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <a className="btn" href="?v=nuevo">
          <Plus size={17} /> Agregar producto
        </a>
      </div>
      <div className="row batch">
        <select
          aria-label="Filtrar estado"
          value={stock}
          onChange={(e) => {
            set([])
            filter(e.target.value)
          }}
        >
          <option value="">Todos los estados</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Filtrar local"
          value={store}
          onChange={(e) => {
            set([])
            local(e.target.value)
          }}
        >
          <option value="">Todos los locales</option>
          {a.stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className={'row batch bulk ' + (!ids.length ? 'inactive' : '')}>
        <label>
          <input
            type="checkbox"
            checked={!!items.length && items.every((p) => ids.includes(p.id))}
            onChange={(e) => set(e.target.checked ? items.map((p) => p.id) : [])}
          />{' '}
          Seleccionar ({ids.length})
        </label>
        <select
          aria-label="Actualizar selección"
          value=""
          disabled={!ids.length}
          onChange={(e) => save(ids.map((id) => ({ id, stock: e.target.value })))}
        >
          <option disabled value="">
            Cambiar disponibilidad
          </option>
          {statuses.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {a.plan.level_no >= 1 && (
          <button
            disabled={!ids.length}
            className="link"
            onClick={() => {
              const collection = prompt(
                'Nombre de la colección del local. Deja vacío para retirar de la colección.',
              )
              if (collection !== null) run('business/collection', { ids, collection })
            }}
          >
            Organizar en colección
          </button>
        )}
        {a.plan.level_no >= 2 && (
          <button
            disabled={!ids.length}
            className="link"
            onClick={() => {
              const price = prompt('Nuevo precio unitario en soles para la selección')
              if (price) save(ids.map((id) => ({ id, cents: Math.round(+price * 100) })))
            }}
          >
            Precio en lote
          </button>
        )}
      </div>
      <details className="archive">
        <summary>Archivados ({a.archived.length})</summary>
        {a.archived.map((o) => (
          <div className="adminrow" key={o.id}>
            <strong>{o.name}</strong>
            <div className="row">
              <button
                className="outline"
                onClick={() => run('business/archived', { action: 'restore', id: o.id })}
              >
                Restaurar
              </button>
              <button
                onClick={() => {
                  if (
                    confirm(
                      '¿Retirar esta ficha de forma definitiva de tu catálogo? Se conserva el historial.',
                    )
                  )
                    run('business/archived', { action: 'remove', id: o.id })
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        ))}
      </details>
      {!items.length && <p>Aún no hay coincidencias.</p>}
      {!!items.length && (
        <div className="stockHead" aria-hidden="true">
          <i />
          Producto<span>Precio</span>
          <span>Disponibilidad</span>
          <span>Acciones</span>
        </div>
      )}
      {items.map((o) => (
        <div className="stock" data-stock={o.status} key={o.id}>
          <input
            type="checkbox"
            aria-label={'Seleccionar ' + o.name}
            checked={ids.includes(o.id)}
            onChange={(e) => set(e.target.checked ? [...ids, o.id] : ids.filter((i) => i !== o.id))}
          />
          <div>
            {o.photos && <img className="mini" src={o.photos.split(',')[0]} alt="" />}
            <strong>{o.name}</strong>
            <small>
              {a.stores.find((s) => s.id === o.store_id)?.name} {o.collection && ' · ' + o.collection}
            </small>
            {(!o.active || !o.product_active) && <small>Suspendida</small>}
            {!o.in_plan && <small>Fuera del límite del plan</small>}
            {o.creator === a.mid && !o.shared && !o.photos?.includes('/demo/') ? (
              <button className="link" onClick={() => edit(o)}>
                Editar ficha
              </button>
            ) : (
              <button className="link" onClick={() => edit({ ...o, correction: true })}>
                Proponer corrección
              </button>
            )}
          </div>
          <form
            className="inline"
            onSubmit={(e) => {
              e.preventDefault()
              save([
                { id: o.id, cents: Math.round(Number(new FormData(e.currentTarget).get('price')) * 100) },
              ])
            }}
          >
            S/{' '}
            <input
              aria-label={'Precio ' + o.name}
              required
              type="number"
              name="price"
              min=".01"
              step=".01"
              defaultValue={(o.cents / 100).toFixed(2)}
            />
            <button aria-label="Guardar precio">
              <Check size={18} />
            </button>
          </form>
          <div>
            <select
              aria-label={'Disponibilidad ' + o.name}
              value={o.status}
              onChange={(e) => save([{ id: o.id, stock: e.target.value }])}
            >
              {statuses.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <small>{date(o.checked_at)}</small>
          </div>
          <button
            className="report"
            onClick={() => {
              if (confirm('¿Archivar esta oferta?')) save([{ id: o.id, archive: true }])
            }}
          >
            Archivar
          </button>
        </div>
      ))}
      {item && (
        <Modal close={() => edit(null)} title={item.correction ? 'Proponer corrección' : 'Editar producto'}>
          {item.correction ? (
            <>
              <p>{item.name} · Se enviará a revisión administrativa.</p>
              <Form
                button="Enviar propuesta"
                submit={async (v) => {
                  await send('business/correct', { id: item.product_id, ...v })
                  sessionStorage.saved = 'Propuesta enviada'
                  location.reload()
                }}
              >
                <Field name="note" label="Dato actual y cambio sugerido" type="textarea" maxLength={500} />
              </Form>
            </>
          ) : (
            <ProductForm a={a} item={item} />
          )}
        </Modal>
      )}
      {a.plan.level_no >= 2 && <Batch a={a} />}
    </>
  )
}
function Merchant({ view }: any) {
  const { data: a, error } = useData('business'),
    [store, edit] = useState<any>(null)
  const { user } = useApp()
  if (!a) return <Loading error={error} />
  const local = (
    <>
      <div className="between">
        <h2>Establecimientos</h2>
        {a.stores.length < a.plan.branches && (
          <button className="btn" onClick={() => edit({})}>
            Registrar local
          </button>
        )}
      </div>
      {a.stores.map((s) => (
        <div key={s.id} className="adminrow">
          <div>
            <h3>{s.name}</h3>
            <p>
              {s.state} · {s.address}
            </p>
            {s.state === 'Aprobado' && (
              <a className="link" href={'/comercio/' + s.id}>
                Catálogo público ↗
              </a>
            )}
          </div>
          <button className="outline" onClick={() => edit(s)}>
            Editar
          </button>
        </div>
      ))}
      {store && (
        <Modal title="Datos de mi negocio" close={() => edit(null)}>
          <StoreForm s={store} a={a} />
        </Modal>
      )}
    </>
  )
  if (view === 'local' || (!a.stores.length && ['productos', 'nuevo'].includes(view))) return local
  if (view === 'nuevo') {
    const draft = a.drafts.find((d) => d.id === Number(params.get('draft')))
    return (
      <>
        {a.drafts.length > 0 && (
          <details>
            <summary>Borradores · {a.drafts.length}</summary>
            {a.drafts.map((d) => (
              <p key={d.id}>
                <a className="link" href={'?v=nuevo&draft=' + d.id}>
                  {d.body.name || 'Sin nombre'} · #{d.id}
                </a>
              </p>
            ))}
            <a href="?v=nuevo">Nueva ficha</a>
          </details>
        )}
        <ProductForm a={a} item={draft ? { ...draft.body, draft_id: draft.id } : {}} />
      </>
    )
  }
  if (view === 'productos') return <Stock a={a} />
  if (view === 'plan')
    return (
      <>
        <h2>
          {a.plan.name} · {a.used} de {a.plan.capacity} publicaciones
        </h2>
        <p>
          {a.sub
            ? 'Activa desde ' + date(a.sub.starts) + ' · Vence ' + date(a.sub.expires)
            : 'Suscripción vencida. Se aplica el plan gratuito.'}
        </p>
        <Plans
          choose={(id) => {
            if (confirm('¿Enviar solicitud para revisión manual?')) run('business/plan', { plan_id: id })
          }}
        />
        <p>
          Sin cobros. Activación manual por 30 días. Al vencer se muestran los primeros locales y ofertas
          hasta el límite gratuito. Se conservan todos los registros.
        </p>
        {a.subscriptions.map((s) => (
          <p key={s.id}>
            {s.name} · {s.state} · {date(s.created_at)}
          </p>
        ))}
        {a.owner === user.id && (
          <>
            <h2>Equipo</h2>
            {a.members.map((m) => (
              <p key={m.id}>
                {m.name}{' '}
                {m.id !== user.id && (
                  <button onClick={() => run('business/member', { remove: m.id })}>Retirar acceso</button>
                )}
              </p>
            ))}
            {a.members.length < a.plan.seats && (
              <Form submit={(v) => run('business/member', v)} button="Dar acceso de administrador">
                <Field label="Correo de otra cuenta comercial" name="email" type="email" />
              </Form>
            )}
          </>
        )}
      </>
    )
  const stats = a.stats ? (
    <>
      <Metrics
        data={{
          'Vistas de artículos': a.stats.find((x) => x.kind === 'producto')?.n || 0,
          'Visitas al local': a.stats.find((x) => x.kind === 'comercio')?.n || 0,
          'Clics de WhatsApp': a.stats.find((x) => x.kind === 'contacto')?.n || 0,
        }}
      />
      <small>
        Las vistas cuentan aperturas de fichas donde aparece tu local. Los clics no acreditan mensajes ni
        ventas.
      </small>
    </>
  ) : (
    <p>Estadísticas disponibles desde Básico.</p>
  )
  if (view === 'stats')
    return (
      <>
        {stats}
        {a.plan.level_no >= 2 && (
          <div className="charts">
            <div>
              <h3>Más consultados</h3>
              <Bars rows={a.top} />
            </div>
            <div>
              <h3>Actividad diaria</h3>
              <Bars rows={a.daily} />
            </div>
          </div>
        )}
      </>
    )
  return (
    <>
      <Metrics
        data={{
          'En catálogo': a.used,
          Disponibles: a.items.filter((o) => o.status === 'Disponible').length,
          Agotados: a.items.filter((o) => o.status === 'Agotado').length,
          'Por confirmar': a.items.filter((o) => o.status === 'Por confirmar').length,
        }}
      />
      {stats}
      <div className="capacity">
        <div className="between">
          <h3>Plan {a.plan.name}</h3>
          {a.used} de {a.plan.capacity} publicaciones
        </div>
        <progress value={a.used} max={a.plan.capacity} aria-label="Capacidad utilizada" />
        <div className="row">
          <a className="link" href="?v=productos">
            Ver catálogo interno
          </a>
          <a className="link" href="?v=plan">
            Gestionar plan →
          </a>
        </div>
      </div>
      <div className="activity">
        <div>
          <h3>Últimas actualizaciones</h3>
          {!a.items.length ? (
            <p>Agrega un producto para empezar tu catálogo.</p>
          ) : (
            [...a.items]
              .sort((x, y) => Date.parse(y.checked_at) - Date.parse(x.checked_at))
              .slice(0, 4)
              .map((o) => (
                <a href="?v=productos" key={o.id}>
                  {o.photos && <img src={o.photos.split(',')[0]} alt="" />}
                  <strong>
                    {o.name}
                    <small>{date(o.checked_at)}</small>
                  </strong>
                  <Status value={o.status} />
                </a>
              ))
          )}
        </div>
        {a.plan.level_no >= 2 && (
          <div>
            <h3>Productos más consultados</h3>
            <Bars rows={a.top} />
          </div>
        )}
      </div>
      <section>{local}</section>
      <a className="btn" href="?v=productos">
        Administrar productos <ChevronRight size={16} />
      </a>
    </>
  )
}
const groups = {
  stores: 'Establecimientos',
  users: 'Usuarios',
  products: 'Productos',
  quality: 'Calidad de fichas',
  offers: 'Publicaciones',
  categories: 'Categorías',
  reports: 'Reportes',
  plans: 'Planes',
  subscriptions: 'Suscripciones',
  misses: 'Sin resultados',
  requests: 'Solicitudes',
  audit_logs: 'Auditoría',
}
const labels = {
  similar: 'Otros ID con el mismo nombre',
  specs: 'Especificaciones',
  id: 'N.º',
  user_id: 'Responsable',
  offer_id: 'Oferta',
  name: 'Nombre',
  email: 'Correo',
  role: 'Rol',
  active: 'Activo',
  archived: 'Archivado',
  address: 'Dirección',
  hours: 'Horario',
  phone: 'Teléfono',
  lat: 'Latitud',
  lng: 'Longitud',
  whatsapp: 'WhatsApp',
  description: 'Descripción',
  duplicates: 'Posibles duplicados',
  store: 'Local',
  cents: 'Precio',
  stock: 'Disponibilidad',
  brand: 'Marca',
  model: 'Modelo',
  reason: 'Motivo',
  state: 'Estado',
  plan: 'Plan',
  starts: 'Inicio',
  expires: 'Fin',
  created_at: 'Fecha',
  updated_at: 'Actualizado',
  term: 'Consulta',
  qty: 'Cantidad',
  capacity: 'Capacidad',
  branches: 'Locales',
  seats: 'Usuarios',
  level_no: 'Nivel',
  action: 'Acción',
  target: 'Registro',
  resolved: 'Resuelto',
}
function Admin({ view }: any) {
  const page = +(params.get('page') || 1),
    q = params.get('q') || '',
    [row, edit] = useState<Row | null>(null)
  const { data, error } = useData(
    'admin/' +
      view +
      '?page=' +
      page +
      '&q=' +
      encodeURIComponent(q) +
      '&duplicates=' +
      params.get('duplicates'),
  )
  if (!data) return <Loading error={error} />
  const s = data.stats
  return (
    <>
      <Metrics
        data={{
          'Usuarios activos': s.users,
          'Locales pendientes': s.pending,
          'Artículos públicos': s.products,
          Ofertas: s.offers,
          Eventos: s.events,
          'Cambios de plan': s.subscriptions,
          Solicitudes: s.requests,
          'Reportes abiertos': s.reports,
        }}
      />
      <div className="between">
        <form className="inline">
          {['products', 'stores'].includes(view) && (
            <label className="dup">
              <input
                type="checkbox"
                name="duplicates"
                value="1"
                defaultChecked={params.get('duplicates') === '1'}
              />{' '}
              Duplicados
            </label>
          )}
          <input type="hidden" name="v" value={view} />
          <input aria-label="Filtrar" name="q" placeholder="Filtrar registros" defaultValue={q} />
          <button>Buscar</button>
        </form>
        {view === 'categories' && (
          <button className="btn" onClick={() => edit({})}>
            Nueva categoría
          </button>
        )}
      </div>
      <Records data={data} view={view} edit={edit} labels={labels} />
      {!data.total && <p>Sin registros.</p>}
      <Pager
        page={page}
        total={data.total}
        go={(n) =>
          nav(
            '?v=' +
              view +
              '&q=' +
              encodeURIComponent(q) +
              '&duplicates=' +
              params.get('duplicates') +
              '&page=' +
              n,
          )
        }
      />
      {row && (
        <Modal title={groups[view]} close={() => edit(null)}>
          <h3>{row.name}</h3>
          <Form
            button={view === 'reports' ? 'Resolver reporte' : 'Guardar decisión'}
            submit={async (v) => {
              await send('admin/' + view, { ...v, id: row.id, active: v.active === 'Sí' })
              location.reload()
            }}
          >
            {view === 'stores' && (
              <Field
                label="Revisión interna"
                name="state"
                value={row.state}
                options={['Pendiente', 'Aprobado', 'Rechazado', 'Suspendido']}
              />
            )}
            {view === 'subscriptions' && (
              <Field label={'Solicitud de ' + row.plan} name="state" options={['Activa', 'Rechazada']} />
            )}
            {view === 'categories' && <Field name="name" label="Nombre" value={row.name} />}
            {view === 'plans' &&
              ['cents', 'capacity', 'branches', 'seats'].map((k) => (
                <Field
                  key={k}
                  label={k === 'cents' ? 'Precio en céntimos' : labels[k]}
                  name={k}
                  type="number"
                  min={k === 'cents' ? 0 : 1}
                  value={row[k]}
                />
              ))}
            {'active' in row && (
              <Field label="Activo" name="active" value={row.active ? 'Sí' : 'No'} options={['Sí', 'No']} />
            )}
            <Field label="Motivo de la decisión" name="reason" maxLength={300} />
          </Form>
        </Modal>
      )}
    </>
  )
}
export default function Panel() {
  const { user, orgs } = useApp(),
    admin = user.role === 'admin',
    tabs = admin
      ? groups
      : {
          inicio: 'Resumen',
          productos: 'Mis productos',
          nuevo: 'Agregar producto',
          local: 'Mi negocio',
          stats: 'Estadísticas',
          plan: 'Mi plan',
        }
  const v = params.get('v') || Object.keys(tabs)[0],
    view = Object.hasOwn(tabs, v) ? v : Object.keys(tabs)[0]
  const icons = {
    inicio: LayoutGrid,
    productos: Package,
    nuevo: Plus,
    local: Store,
    stats: ChartNoAxesColumn,
    plan: CreditCard,
    stores: Store,
    users: UserRound,
    products: Package,
    quality: FileSearch,
    offers: ClipboardList,
    categories: Folder,
    reports: ShieldCheck,
    plans: CreditCard,
    subscriptions: ClipboardList,
    misses: FileSearch,
    requests: FileSearch,
    audit_logs: ShieldCheck,
  }
  return (
    <div className={'dashboard ' + (admin ? 'admin' : 'merchant')}>
      <aside>
        <span className="kicker">{admin ? 'Control interno' : 'Área comercial'}</span>
        <h3>{admin ? 'Administración' : 'CercaPuno Negocios'}</h3>
        {orgs.length > 1 && (
          <select
            aria-label="Organización"
            defaultValue={sessionStorage.org || orgs[0].id}
            onChange={(e) => {
              sessionStorage.org = e.target.value
              location.reload()
            }}
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
        <select
          className="mobileTabs"
          value={view}
          aria-label="Sección del panel"
          onChange={(e) => nav('?v=' + e.target.value)}
        >
          {Object.entries(tabs).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <div>
          {Object.entries(tabs).map(([k, l]) => (
            <a key={k} aria-current={view === k ? 'page' : undefined} href={'?v=' + k}>
              {React.createElement(icons[k], { size: 17 })}
              {l}
            </a>
          ))}
        </div>
        <a href="/cuenta">Mi cuenta ↗</a>
      </aside>
      <div>
        <div className="workspaceTitle between">
          <div>
            <small>
              {admin
                ? 'Administración / Supervisión'
                : orgs.find((o) => o.id === Number(sessionStorage.org))?.name || orgs[0]?.name || user.name}
            </small>
            <h1>{tabs[view]}</h1>
          </div>
          {!admin && view === 'inicio' ? (
            <a className="btn" href="?v=nuevo">
              <Plus size={18} /> Agregar producto
            </a>
          ) : admin ? (
            <span className="operator">{user.name}</span>
          ) : null}
        </div>
        <Notice />
        {admin ? view === 'quality' ? <Quality /> : <Admin view={view} /> : <Merchant view={view} />}
      </div>
    </div>
  )
}
function Notice() {
  const [msg, tell] = useState(sessionStorage.saved)
  React.useEffect(() => {
    sessionStorage.removeItem('saved')
    const t = setTimeout(() => tell(''), 4000)
    return () => clearTimeout(t)
  }, [])
  return msg ? (
    <p role="status" className="notice">
      {msg}
    </p>
  ) : null
}
