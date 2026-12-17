import express from 'express'
import helmet from 'helmet'
import cookies from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { ZodError } from 'zod'
import { env, prod, fail } from './db.mjs'
import { auth, identify } from './auth.mjs'
import { catalog } from './catalog.mjs'
import { business } from './business.mjs'
import { admin } from './admin.mjs'
export const app = express()
if (prod && env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(
  helmet({
    contentSecurityPolicy:
      prod || !process.argv.includes('--dev')
        ? {
            directives: {
              'upgrade-insecure-requests': prod ? [] : null,
              'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org'],
              'style-src': ["'self'", "'unsafe-inline'"],
              'font-src': ["'self'"],
              'form-action': ["'self'"],
            },
          }
        : false,
    strictTransportSecurity: prod ? undefined : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
)
const api = express.Router()
app.use('/api', api)
const limiter = (limit) =>
  rateLimit({ limit, windowMs: 60000, message: { error: 'Espera un minuto antes de volver a intentar.' } })
api.use(
  (r, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (
      r.method !== 'GET' &&
      r.method !== 'HEAD' &&
      (r.get('x-cerca') !== '1' ||
        r.get('sec-fetch-site') === 'cross-site' ||
        (prod && r.get('origin') !== env.APP_ORIGIN))
    )
      fail('Origen no permitido', 403)
    next()
  },
  limiter(350),
  cookies(),
  express.json({ limit: '256kb' }),
  identify,
)
api.use('/auth', limiter(12))
api.use('/business/upload', limiter(15))
const route =
  (method) =>
  (path, handle, role, ...middleware) =>
    api[method](
      path,
      (r, res, next) => {
        if (role && !r.user) fail('Inicia sesión', 401)
        if (role && role !== 'user' && r.user.role !== role) fail('Acceso restringido', 403)
        next()
      },
      ...middleware,
      async (r, res) => {
        const value = await handle(r, res)
        if (!res.headersSent) res.json(value ?? { ok: true })
      },
    )
for (const fn of [auth, catalog, business, admin]) fn(route('get'), route('post'))
api.use((r, res) => res.status(404).json({ error: 'Ruta desconocida' }))
api.use((err, r, res, next) => {
  if (err instanceof ZodError)
    return res
      .status(400)
      .json({ error: 'Revisa el campo ' + (err.issues[0].path.join(' ') || 'solicitado') + '.' })
  if (err.code === 'ER_DUP_ENTRY')
    return res.status(409).json({ error: 'Ya existe ese registro. Revisa el correo, artículo o dirección.' })
  if (err.name === 'MulterError' || err.code === 'ER_NO_REFERENCED_ROW_2' || err.type)
    return res.status(400).json({ error: 'Datos o archivo inválidos.' })
  if (!err.status) console.error(prod ? 'Error interno' : err)
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : 'No pudimos completar la operación.' })
})
