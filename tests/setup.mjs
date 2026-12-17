import { findMySQL } from '../scripts/mysql.mjs'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import mysql from 'mysql2/promise'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const path = resolve('.runtime/test')
const bin = findMySQL()
const args = [
  '--no-defaults',
  '--datadir=' + path + '/data',
  '--port=33428',
  '--mysqlx=OFF',
  '--bind-address=127.0.0.1',
  '--skip-log-bin',
  '--innodb-buffer-pool-size=64M',
  '--console',
]
fs.mkdirSync(path, { recursive: true, mode: 0o700 })
if (!fs.existsSync(path + '/password')) {
  const pass = randomBytes(26).toString('hex')
  fs.writeFileSync(path + '/init.sql', "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + pass + "';\n", {
    mode: 0o600,
  })
  assert.equal(
    spawnSync(bin, [...args, '--initialize-insecure', '--init-file=' + path + '/init.sql'], {
      stdio: 'inherit',
    }).status,
    0,
  )
  fs.writeFileSync(path + '/password', pass, { mode: 0o600 })
  fs.unlinkSync(path + '/init.sql')
}
const server = spawn(bin, args, { stdio: 'ignore', windowsHide: true })
const key = path + '/data/public_key.pem'
Object.assign(process.env, {
  NODE_ENV: 'test',
  DEMO: 'true',
  PORT: '4181',
  DB_HOST: '127.0.0.1',
  DB_PORT: '33428',
  DB_USER: 'root',
  DB_PASS: fs.readFileSync(path + '/password', 'utf8'),
  DB_NAME: 'qa_' + randomBytes(6).toString('hex') + '_demo',
  LOCAL_KEY: key,
  SMTP_URL: '',
  DB_CA: '',
})
let conn
for (let i = 0; i < 50; i++) {
  await wait(300)
  try {
    conn = await mysql.createConnection({
      host: '127.0.0.1',
      port: 33428,
      user: 'root',
      password: process.env.DB_PASS,
      serverPublicKey: fs.readFileSync(key),
    })
    break
  } catch (e) {
    if (i === 49) throw e
  }
}
assert.equal(server.exitCode, null)
const [[serverInfo]] = await conn.query('SELECT @@datadir AS location')
assert.equal(
  fs.realpathSync(serverInfo.location),
  fs.realpathSync(path + '/data'),
  'El puerto 33428 ya está ocupado por otra instancia',
)
await conn.query('CREATE DATABASE ' + process.env.DB_NAME + ' CHARACTER SET utf8mb4')
export const { pool, db } = await import('../server/db.mjs')
export async function close() {
  await pool.end()
  await conn.query('SHUTDOWN')
  await conn.end()
}
await import('../server/migrate.mjs')
const { testKey } = await import('../server/seed.mjs')
export const credentials = (role) => ({ email: role + '@demo.test', password: testKey })
export async function serve() {
  const child = spawn(process.execPath, ['server/start.mjs'], { stdio: 'inherit', windowsHide: true })
  for (let i = 0; i < 50; i++) {
    await wait(150)
    if (child.exitCode !== null) throw Error('Error al iniciar')
    try {
      if ((await fetch('http://127.0.0.1:4181/api/init')).ok) return child
    } catch {}
  }
  child.kill()
  throw Error('Tiempo de espera')
}
export async function stop(child) {
  await new Promise((resolve) => {
    child.once('exit', resolve)
    child.kill()
  })
}
