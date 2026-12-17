import { Explorer } from './maps'
import React, { useState, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  Heart,
  Menu,
  ChevronDown,
  UserRound,
  MapPin,
  ArrowUpRight,
  Navigation,
  Store,
  X,
  ArrowRight,
} from 'lucide-react'
import './fonts.css'
import './style.css'
import './results.css'
import './espacios.css'
import { Context, send, useApp, useData, Loading, Form, Field, zones, Modal, nav, url, money } from './ui'
import { Home, Catalog, Detail, Stores, StorePage, Favorites } from './catalog'
const Panel = lazy(() => import('./panel'))
const [path, id] = location.pathname.slice(1).split('/')
const params = new URLSearchParams(location.search)
function Brand() {
  return (
    <a className="brand" href="/">
      <img alt="CercaPuno" src="/identidad/B-firma.svg" />
    </a>
  )
}
function Header() {
  const { demo, user, zone, open } = useApp(),
    [menu, set] = useState(false),
    [compact, shrink] = useState(false)
  useEffect(() => {
    const onScroll = () => shrink(scrollY > 360)
    onScroll()
    addEventListener('scroll', onScroll, { passive: true })
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        set(false)
        document.querySelector<HTMLButtonElement>('.burger')?.focus()
      }
    }
    if (menu) addEventListener('keydown', escape)
    return () => {
      removeEventListener('scroll', onScroll)
      removeEventListener('keydown', escape)
    }
  }, [menu])
  return (
    <>
      <header className={compact ? 'compact' : ''}>
        <div className="wrap row">
          <button className="burger" aria-label="Menú" aria-expanded={menu} onClick={() => set(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
          <Brand />
          <nav className={menu ? 'shown' : ''} onClick={() => set(false)}>
            <a href="/explorar">Explorar</a>
            <a href="/#categorias">Categorías</a>
            <a href="/comercios">Mapa de comercios</a>
            <a href="/#como">Cómo funciona</a>
            <a className="link" href="/negocios">
              Para negocios <ArrowUpRight size={16} />
            </a>
            {user && user.role !== 'consumidor' && (
              <a className="mobile" href="/panel">
                Mi panel
              </a>
            )}
          </nav>
          <div className="tools row">
            {(path || compact) && (
              <button
                className="quick"
                aria-label="Ir al buscador"
                onClick={() => {
                  const input = document.querySelector<HTMLInputElement>('.finder input')
                  if (!input) nav('/#buscar')
                  else {
                    input.scrollIntoView({ block: 'center' })
                    input.focus({ preventScroll: true })
                  }
                }}
              >
                <Search size={19} />
              </button>
            )}
            <button
              className="location"
              onClick={() => open('zone')}
              aria-label={(zone === 'Puno, centro' ? 'Puno, Perú' : zone) + ' · Elegir ubicación'}
            >
              <MapPin size={19} />
              <span>{zone === 'Puno, centro' ? 'Puno, Perú' : zone}</span>
              <ChevronDown size={14} />
            </button>
            <a href="/favoritos" aria-label="Favoritos">
              <Heart size={21} />
            </a>
            <a href="/cuenta" aria-label={user ? 'Mi cuenta' : 'Ingresar a mi cuenta'}>
              <UserRound size={21} />
              <span>{user ? 'Mi cuenta' : 'Ingresar'}</span>
            </a>
          </div>
        </div>
      </header>
    </>
  )
}
function Account() {
  const { user, recent, zone, demo } = useApp(),
    [mode, set] = useState(path === 'recuperar' ? 'reset' : params.has('registro') ? 'register' : 'login'),
    [msg, tell] = useState('')
  if (user && mode !== 'reset')
    return (
      <div className="narrow account">
        <h1>Mi cuenta</h1>
        <p>
          {user.email} · {user.role}
        </p>
        {user.role !== 'consumidor' && (
          <a className="btn" href="/panel">
            Ir al panel <ArrowRight size={18} />
          </a>
        )}
        <Form
          submit={async (v) => {
            await send('profile', { ...v, history: !!v.history, clear: !!v.clear, zone: v.zone || null })
            location.reload()
          }}
        >
          <Field name="name" label="Nombre" value={user.name} />
          <Field
            label="Ubicación preferida"
            name="zone"
            required={false}
            options={[{ id: '', name: 'Usar la del navegador' }, ...Object.keys(zones)]}
            value={user.zone || ''}
          />
          <label>
            <input type="checkbox" name="history" defaultChecked={!!user.history} /> Guardar búsquedas en mi
            cuenta
          </label>
          <label>
            <input type="checkbox" name="clear" /> Borrar búsquedas anteriores
          </label>
        </Form>
        <HeadingSmall title="Búsquedas recientes" />
        <div className="row">
          {recent.map((r) => (
            <a key={r.term} className="link" href={url(r.term)}>
              {r.term}
            </a>
          ))}
          {!recent.length && 'Sin historial'}
        </div>
        <p>
          <a href="/favoritos">Mis favoritos →</a>
        </p>
        <button
          className="outline"
          onClick={async () => {
            await send('logout', {})
            sessionStorage.clear()
            nav('/')
          }}
        >
          Cerrar sesión
        </button>
      </div>
    )
  const titles = {
    login: 'Iniciar sesión',
    register: 'Crear cuenta',
    recover: 'Recuperar acceso',
    reset: 'Nueva contraseña',
  }
  return (
    <div className="narrow">
      <h1>{titles[mode]}</h1>
      <Form
        key={mode}
        button={titles[mode]}
        submit={async (v) => {
          await send('auth/' + mode, { ...v, token: location.hash.slice(1) })
          if (mode === 'recover') return tell('Si existe la cuenta recibirás un enlace de recuperación.')
          if (mode === 'reset') {
            history.replaceState(null, '', '/cuenta')
            set('login')
            tell('Contraseña actualizada.')
            return
          }
          if (mode === 'register') await send('auth/login', v)
          sessionStorage.removeItem('org')
          const d = await send('init')
          const guest = JSON.parse(localStorage.favs || '[]')
          for (const key of guest)
            await send('favorites', {
              key: key.slice(1),
              type: key[0] === 'p' ? 'product_id' : 'store_id',
              add: true,
            })
          localStorage.removeItem('favs')
          nav(d.user.role === 'consumidor' ? '/cuenta' : '/panel')
        }}
      >
        {mode === 'register' && (
          <>
            <Field label="Nombre" name="name" />
            <Field
              name="role"
              label="Tipo de cuenta"
              options={[
                { id: 'consumidor', name: 'Consumidor' },
                { id: 'comerciante', name: 'Comerciante' },
              ]}
              value={params.get('registro')}
            />
          </>
        )}
        {mode !== 'reset' && (
          <Field type="email" name="email" label="Correo electrónico" autoComplete="email" />
        )}
        {mode !== 'recover' && (
          <Field
            type="password"
            minLength={10}
            name="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            label="Contraseña (mínimo 10 caracteres)"
          />
        )}
        {mode === 'register' && (
          <label>
            <input type="checkbox" required /> Leí las{' '}
            <a className="link" href="/privacidad" target="_blank">
              condiciones y privacidad
            </a>
          </label>
        )}
      </Form>
      <p role="status">{msg}</p>
      <div className="row">
        {['login', 'register', 'recover']
          .filter((k) => k !== mode)
          .map((k) => (
            <button
              className="link"
              key={k}
              onClick={() => {
                tell('')
                set(k)
              }}
            >
              {titles[k]}
            </button>
          ))}
      </div>
      {demo && <p className="note">Demo local · Cuentas de prueba en el README.</p>}
    </div>
  )
}
function HeadingSmall({ title }: any) {
  return <h2 className="heading">{title}</h2>
}
export function Plans({ choose }: any) {
  const { plans } = useApp()
  return (
    <div className="plans">
      {plans.map((p) => (
        <article key={p.id}>
          <h3>{p.name}</h3>
          <h2>
            {money(p.cents)} <small>/ mes</small>
          </h2>
          <b>{p.capacity} publicaciones en total</b>
          <p>
            {p.branches} {p.branches === 1 ? 'local' : 'locales'} · {p.seats}{' '}
            {p.seats === 1 ? 'administrador' : 'administradores'}
          </p>
          <p>Búsqueda, catálogo público, ubicación, WhatsApp y actualización de precios y disponibilidad.</p>
          {p.level_no >= 1 && (
            <p>Colecciones personalizadas, promociones de perfil y métricas de visitas y contactos.</p>
          )}
          {p.level_no >= 2 && (
            <p>Importación XLSX y CSV, precios en lote, evolución temporal y artículos más consultados.</p>
          )}
          {choose ? (
            <button className="outline" onClick={() => choose(p.id)}>
              Solicitar {p.name}
            </button>
          ) : (
            <a className="link" href="/cuenta?registro=comerciante">
              Registrar negocio <ArrowRight size={16} />
            </a>
          )}
        </article>
      ))}
    </div>
  )
}
function Business() {
  const { demo } = useApp()
  return (
    <>
      <section className="business">
        <div>
          <span className="kicker">CercaPuno Negocios</span>
          <h1>Tu negocio, más fácil de encontrar.</h1>
          <p>
            Publica tus productos y precios para que las personas que buscan en Puno sepan dónde encontrarte.
          </p>
          <div className="row">
            <a href="/cuenta?registro=comerciante" className="btn">
              Registrar negocio <ArrowUpRight size={18} />
            </a>
            <a href="/panel">Entrar al panel →</a>
          </div>
        </div>
        {demo ? (
          <figure>
            <img alt="Captura del panel comercial con datos de demostración" src="/editorial/panel.webp" />
            <figcaption>Vista del panel · Datos de muestra</figcaption>
          </figure>
        ) : (
          <img alt="" src="/editorial/mostrador840.webp" />
        )}
      </section>
      <section className="steps pitch">
        {[
          [
            'Registra tu local',
            'Indica horarios y dirección. El equipo revisará tu registro antes de publicarlo.',
          ],
          [
            'Publica tu catálogo',
            'Añade una ficha o vincula una variante existente. Actualiza precio y disponibilidad desde la tabla.',
          ],
          [
            'Recibe consultas',
            'Los clientes pueden ubicar el local y contactarte. La venta se concreta directamente contigo.',
          ],
        ].map(([t, d], i) => (
          <div key={t}>
            <b>0{i + 1}</b>
            <h3>{t}</h3>
            <p>{d}</p>
          </div>
        ))}
      </section>
      <HeadingSmall title="Planes para tu negocio" />
      <Plans />
      <p>
        Tarifas propuestas para el piloto. Activación manual por 30 días, sin cobros ni renovación automática.
      </p>
      <HeadingSmall title="Preguntas frecuentes" />
      {[
        [
          '¿Cómo empiezo?',
          'Registra el local, espera la revisión interna y publica. Por ejemplo, busca el cable HDMI de 5 m y vincula tu oferta si coincide la variante.',
        ],
        [
          '¿Qué pasa si se agota?',
          'Marca Agotado en la tabla. Puedes actualizar varias ofertas a la vez en todos los planes.',
        ],
        [
          '¿Cómo se concreta la venta?',
          'El cliente consulta al comercio. CercaPuno no procesa pagos ni garantiza ventas.',
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </>
  )
}
function Page() {
  const { stores, user } = useApp()
  switch (path) {
    case 'explorar':
      return <Catalog />
    case 'comercios':
      return <Explorer />
    case 'comercio':
      return <StorePage id={+id} />
    case 'producto':
      return <Detail id={+id} />
    case 'favoritos':
      return <Favorites />
    case 'cuenta':
    case 'recuperar':
      return <Account />
    case 'negocios':
      return <Business />
    case 'panel':
      return !user ? (
        <Account />
      ) : user.role === 'consumidor' ? (
        <p>Acceso exclusivo para comerciantes y administración.</p>
      ) : (
        <Suspense fallback={<Loading />}>
          <Panel />
        </Suspense>
      )
    case 'privacidad':
      return (
        <div className="narrow">
          <h1>Privacidad y condiciones</h1>
          <p>Condiciones del piloto de CercaPuno en Puno, Perú. La demostración utiliza datos ficticios.</p>
          <h2>Tus datos</h2>
          <p>
            Gestionamos nombre, correo, hash de contraseña, favoritos y preferencias para operar tu cuenta. La
            cookie de sesión dura hasta siete días. Puedes desactivar y borrar el historial. Los favoritos de
            invitado se guardan en este dispositivo.
          </p>
          <p>
            Al elegir GPS enviamos coordenadas para calcular distancias, y conservarlas en esta pestaña hasta
            que la cierres o elijas una zona. Contabilizamos consultas sin resultados y visitas. Evita datos
            personales en búsquedas y reportes. Antes de abrir el piloto se definirán plazos de conservación y
            el canal para ejercer acceso, rectificación, cancelación y oposición. Por ahora contacta al
            responsable de la sesión de prueba.
          </p>
          <h2>Uso del catálogo</h2>
          <p>
            Publica únicamente información comercial y fotos autorizadas. Los comercios responden por precios,
            horarios y existencias. Los datos se revisan internamente y pueden moderarse por abuso. Confirma
            con el local antes de viajar. Al mostrar mapas, el navegador solicita imágenes a OpenStreetMap y
            comparte IP, zona visible y origen del sitio. Al abrir indicaciones o WhatsApp se aplican las
            políticas de esos servicios.
          </p>
        </div>
      )
    default:
      return (
        <p>
          Página no encontrada. <a href="/">Volver al inicio</a>
        </p>
      )
  }
}
function Shell({ data }: any) {
  const [modal, open] = useState(''),
    [saved, set] = useState<string[]>(() =>
      data.user
        ? data.saved.map((s) => (s.product_id ? 'p' + s.product_id : 's' + s.store_id))
        : JSON.parse(localStorage.favs || '[]'),
    )
  const [zone, pick] = useState<string>(data.user?.zone || localStorage.zone || 'Puno, centro'),
    [gps, locate] = useState<number[] | null>(() => JSON.parse(sessionStorage.coords || 'null')),
    [err, warn] = useState('')
  const [online, change] = useState(navigator.onLine)
  useEffect(() => {
    window.onoffline = () => change(false)
    window.ononline = () => location.reload()
    window.onpopstate = () => location.reload()
    if (location.hash === '#buscar') document.querySelector<HTMLInputElement>('.finder input')?.focus()
    else if (location.hash && path !== 'recuperar')
      document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  async function toggle(k: string) {
    const add = !saved.includes(k),
      next = add ? [...saved, k] : saved.filter((v) => v !== k)
    try {
      if (next.length > 200) throw Error('Puedes guardar hasta 200 favoritos.')
      if (data.user)
        await send('favorites', { type: k[0] === 'p' ? 'product_id' : 'store_id', key: +k.slice(1), add })
      else localStorage.favs = JSON.stringify(next)
      set(next)
    } catch (e: any) {
      alert(e.message)
    }
  }
  const coords = gps || zones[zone] || zones['Puno, centro']
  return (
    <Context.Provider value={{ ...data, zone: gps ? 'Mi ubicación' : zone, coords, saved, toggle, open }}>
      <a className="skip" href="#main">
        Ir al contenido
      </a>
      <Header />
      <main id="main" className={path ? 'wrap inner page-' + path : ''}>
        {online ? (
          path ? (
            <Page />
          ) : (
            <Home />
          )
        ) : (
          <p className="empty">Sin conexión. Vuelve a conectarte para consultar precios y disponibilidad.</p>
        )}
      </main>
      <footer>
        <div className="wrap between">
          <Brand />
          <span>
            {data.demo
              ? 'Demostración · Comercios ficticios, imágenes ilustrativas con IA y contactos simulados.'
              : 'Busca el producto. Encuentra quién lo tiene.'}
          </span>
          <a href="/privacidad">Privacidad y condiciones</a>
        </div>
      </footer>
      {modal === 'zone' && (
        <Modal title="Tu ubicación" close={() => open('')}>
          <p>Elige un punto de referencia para estimar distancias en línea recta.</p>
          <div className="form">
            {Object.keys(zones).map((z) => (
              <button
                className="outline"
                key={z}
                onClick={() => {
                  localStorage.zone = z
                  pick(z)
                  sessionStorage.removeItem('coords')
                  locate(null)
                  open('')
                }}
              >
                {z}
              </button>
            ))}
            <button
              className="btn"
              onClick={() =>
                navigator.geolocation
                  ? navigator.geolocation.getCurrentPosition(
                      (p) => {
                        const c = [
                          Math.round(p.coords.latitude * 1000) / 1000,
                          Math.round(p.coords.longitude * 1000) / 1000,
                        ]
                        sessionStorage.coords = JSON.stringify(c)
                        locate(c)
                        open('')
                      },
                      () => warn('No pudimos ubicarte. Elige una zona.'),
                    )
                  : warn('Elige una zona.')
              }
            >
              <Navigation size={16} /> Usar mi ubicación
            </button>
            {err}
          </div>
        </Modal>
      )}
    </Context.Provider>
  )
}
function App() {
  const { data, error } = useData('init')
  return data ? <Shell data={data} /> : <Loading error={error} />
}
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js')
