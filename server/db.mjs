import mysql from 'mysql2/promise'
import fs from 'node:fs'
import { promisify } from 'node:util'
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
if (fs.existsSync('.env')) process.loadEnvFile()
export const env = process.env,
  prod = env.NODE_ENV === 'production',
  demo = env.DEMO === 'true'
if (
  !env.DB_NAME ||
  !env.DB_USER ||
  !env.DB_PASS ||
  demo !== /_demo$/.test(env.DB_NAME) ||
  (prod && (demo || !env.APP_ORIGIN?.startsWith('https://')))
)
  throw Error('Revisa entorno, credenciales, sufijo _demo y origen HTTPS.')
export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: Number(env.DB_PORT || 3306),
  user: env.DB_USER,
  password: env.DB_PASS,
  database: env.DB_NAME,
  timezone: 'Z',
  decimalNumbers: true,
  connectionLimit: 8,
  charset: 'utf8mb4',
  ...(env.DB_CA
    ? { ssl: { ca: fs.readFileSync(env.DB_CA) } }
    : demo && env.DB_HOST === '127.0.0.1' && fs.existsSync(env.LOCAL_KEY || '.runtime/mysql/public_key.pem')
      ? { serverPublicKey: fs.readFileSync(env.LOCAL_KEY || '.runtime/mysql/public_key.pem') }
      : {}),
})
pool.on('connection', (c) => c.query("SET time_zone='+00:00'"))
export const query =
  (c) =>
  async (sql, args = []) =>
    (await c.query(sql, args))[0]
export const db = query(pool)
export async function tx(fn) {
  const c = await pool.getConnection()
  try {
    await c.beginTransaction()
    const data = await fn(query(c))
    await c.commit()
    return data
  } catch (e) {
    await c.rollback()
    throw e
  } finally {
    c.release()
  }
}
export const fail = (msg, status = 400) => {
  throw Object.assign(Error(msg), { status })
}
export const token = () => randomBytes(32).toString('hex'),
  digest = (t) => createHash('sha256').update(t).digest('hex')
export const hash = async (pass, salt = token()) =>
  salt + ':' + (await promisify(scrypt)(pass, salt, 64, { N: 32768, maxmem: 67108864 })).toString('hex')
export const check = async (pass, h) =>
  timingSafeEqual(Buffer.from(await hash(pass, h.split(':')[0])), Buffer.from(h))
export const id = z.coerce.number().int().positive().max(2147483647),
  str = (max = 100) => z.string().trim().min(1).max(max),
  optional = (max = 100) => z.string().trim().max(max).default(''),
  email = z.string().trim().toLowerCase().email().max(180)
export const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d)[.,](\d)/g, '$1decimal$2')
    .replace(/(\d)\s*%/g, '$1pct')
    .replace(
      /(\d)\s*(vatios?|watts?|litros?|hojas?|pulgadas?|mhz|hz|mah|mm|l|v|a|teclas|puntos|unidades)\b/g,
      (_, n, u) => n + (/^(vat|wat)/.test(u) ? 'w' : u.startsWith('litro') ? 'l' : u),
    )
    .replace(/\bddr\s+([345])\b/g, 'ddr$1')
    .replace(/\bso[ -]dimm\b/g, 'sodimm')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(?:u s b|usb) *(?:tipo *)?c\b/g, 'usbc')
    .replace(/\bblu[e]? tooth\b/g, 'bluetooth')
    .replace(/(\d) *(?:gigas?|gbytes?)\b/g, '$1gb')
    .replace(/\busb (?:tipo )?c\b/g, 'usbc')
    .replace(
      /(\d) *(metros?|m|gb|gigabytes?|w|cm)\b/g,
      (_, n, u) => n + (u.startsWith('g') ? 'gb' : u.startsWith('m') ? 'm' : u),
    )
    .replace(/\b(de|para|la|el|con)\b/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
export const stale = z.coerce
  .number()
  .int()
  .positive()
  .parse(env.STALE_HOURS || 72)
export const effective =
  "IF(o.stock='Disponible' AND o.checked_at < UTC_TIMESTAMP() - INTERVAL " +
  stale +
  " HOUR,'Por confirmar',o.stock)"
export const main = (url) =>
  process.argv[1] &&
  decodeURIComponent(new URL(url).pathname).replace(/^\/(.:)/, '$1') === process.argv[1].replaceAll('\\', '/')
