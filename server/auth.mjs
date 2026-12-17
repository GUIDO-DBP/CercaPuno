import fs from 'node:fs/promises'
import { demo } from './db.mjs'
import { db, tx, env, fail, email, str, id, token, digest, hash, check, prod } from './db.mjs'
import { z } from 'zod'
import nodemailer from 'nodemailer'
const password = z.string().min(10).max(128)
const login = z.object({ email, password })
const cookie = { httpOnly: true, sameSite: 'lax', secure: prod, path: '/' }
export async function identify(r, res, next) {
  if (r.cookies.cp) {
    const [user] = await db(
      'SELECT u.id,u.name,u.role,u.email,u.zone,u.history FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.digest=? AND s.expires>UTC_TIMESTAMP() AND u.active=1',
      [digest(r.cookies.cp)],
    )
    r.user = user
  }
  next()
}
export function auth(get, post) {
  post('/auth/register', async (r) => {
    const data = login.extend({ role: z.enum(['comerciante', 'consumidor']), name: str() }).parse(r.body)
    const pass = await hash(data.password)
    await tx(async (q) => {
      const { insertId: uid } = await q('INSERT INTO users SET ?', [
        { email: data.email, name: data.name, role: data.role, pass },
      ])
      if (data.role === 'comerciante') {
        const { insertId: mid } = await q('INSERT INTO merchants(owner) VALUES (?)', [uid])
        await q('INSERT INTO members(merchant_id,user_id) VALUES (?,?)', [mid, uid])
        await q(
          "INSERT INTO subscriptions(merchant_id,plan_id,state,starts) VALUES (?,1,'Activa',UTC_TIMESTAMP())",
          [mid],
        )
      }
    })
  })
  post('/auth/login', async (r, res) => {
    const values = login.parse(r.body)
    const [user] = await db('SELECT * FROM users WHERE email=? AND active=1', [values.email])
    if (!user || !(await check(values.password, user.pass))) fail('Revisa tus datos de acceso.', 401)
    const t = token()
    await db('INSERT INTO sessions(user_id,digest,expires) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 7 DAY)', [
      user.id,
      digest(t),
    ])
    res.cookie('cp', t, { ...cookie, maxAge: 604800000 })
    return { role: user.role }
  })
  post('/logout', async (r, res) => {
    await db('DELETE FROM sessions WHERE digest=?', [digest(r.cookies.cp || '')])
    res.clearCookie('cp', cookie)
  })
  post('/auth/recover', async (r) => {
    const local = demo && !prod && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(r.socket.remoteAddress)
    if (!local && (demo || !prod || !env.SMTP_URL || !env.MAIL_FROM || !env.APP_ORIGIN))
      fail('Recuperación pendiente de configurar el correo SMTP.', 503)
    const [user] = await db('SELECT id,email FROM users WHERE email=? AND active=1', [
      email.parse(r.body.email),
    ])
    if (user) {
      const t = token()
      await db('INSERT INTO resets(user_id,digest,expires) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 30 MINUTE)', [
        user.id,
        digest(t),
      ])
      if (local) {
        const transport = nodemailer.createTransport({ streamTransport: true, buffer: true })
        const { message } = await transport.sendMail({
          from: 'pruebas@demo.test',
          to: user.email,
          subject: 'Recuperar acceso',
          text: 'http://127.0.0.1:' + (env.PORT || 4180) + '/recuperar#' + t,
          textEncoding: 'base64',
        })
        const dir = env.NODE_ENV === 'test' ? '.runtime/test' : '.runtime'
        await fs.mkdir(dir, { recursive: true })
        await fs.writeFile(dir + '/recuperacion.eml', message, { mode: 0o600 })
        return
      }
      nodemailer
        .createTransport(env.SMTP_URL, { disableFileAccess: true, disableUrlAccess: true })
        .sendMail({
          from: env.MAIL_FROM,
          to: user.email,
          subject: 'Recupera tu acceso a CercaPuno',
          text: 'Enlace de un solo uso válido por 30 minutos. ' + env.APP_ORIGIN + '/recuperar#' + t,
        })
        .catch(() => console.error('Error de entrega SMTP'))
    }
  })
  post('/auth/reset', async (r) => {
    const pass = await hash(password.parse(r.body.password))
    await tx(async (q) => {
      const [row] = await q(
        'SELECT user_id FROM resets WHERE digest=? AND expires>UTC_TIMESTAMP() FOR UPDATE',
        [digest(str().parse(r.body.token))],
      )
      if (!row) fail('Enlace inválido o vencido.')
      await q('UPDATE users SET pass=? WHERE id=?', [pass, row.user_id])
      for (const t of ['resets', 'sessions']) await q('DELETE FROM ' + t + ' WHERE user_id=?', [row.user_id])
    })
  })
  post(
    '/profile',
    async (r) => {
      const data = z.object({ name: str(), zone: str(80).nullable(), history: z.boolean() }).parse(r.body)
      await db('UPDATE users SET ? WHERE id=?', [data, r.user.id])
      if (!data.history || r.body.clear === true)
        await db('DELETE FROM search_history WHERE user_id=?', [r.user.id])
    },
    'user',
  )
  post(
    '/favorites',
    async (r) => {
      const { type, key, add } = z
        .object({ type: z.enum(['store_id', 'product_id']), key: id, add: z.boolean() })
        .parse(r.body)
      if (add)
        await db('INSERT INTO favorites SET ? ON DUPLICATE KEY UPDATE updated_at=UTC_TIMESTAMP()', [
          { user_id: r.user.id, [type]: key },
        ])
      else await db('DELETE FROM favorites WHERE user_id=? AND ' + type + '=?', [r.user.id, key])
    },
    'user',
  )
}
