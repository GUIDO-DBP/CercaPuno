import './output.mjs'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import fs from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import mysql from 'mysql2/promise'
import request from 'supertest'
import assert from 'node:assert/strict'
const bin = process.env.MARIA_BIN
if (!bin) throw Error('Define MARIA_BIN con el directorio bin de MariaDB para ejecutar esta prueba opcional.')
const path = resolve('.runtime/maria_qa')
const passfile = resolve('.runtime/mariatest')
if (!fs.existsSync(passfile)) {
  const secret = randomBytes(24).toString('hex')
  const result = spawnSync(
    bin + '/mysql_install_db.exe',
    ['--datadir=' + path, '--port=33429', '--password=' + secret],
    { stdio: 'inherit', windowsHide: true },
  )
  if (result.status !== 0) throw result.error || Error('Inicialización de MariaDB fallida.')
  fs.writeFileSync(passfile, secret)
}
const schema = 'compat_' + Date.now() + '_demo'
const password = fs.readFileSync(passfile, 'utf8')
const instance = spawn(
  bin + '/mysqld.exe',
  [
    '--no-defaults',
    '--datadir=' + path,
    '--port=33429',
    '--bind-address=127.0.0.1',
    '--innodb-buffer-pool-size=64M',
    '--console',
  ],
  { windowsHide: true, stdio: 'inherit' },
)
let conn, pool
try {
  for (let i = 0; i < 50; i++) {
    await wait(250)
    if (instance.exitCode !== null) throw Error('Fallo de inicio')
    try {
      conn = await mysql.createConnection({ host: '127.0.0.1', port: 33429, user: 'root', password })
      break
    } catch (e) {
      if (i === 49) throw e
    }
  }
  await conn.query('CREATE DATABASE ' + schema + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DEMO: 'true',
    DB_NAME: schema,
    DB_PORT: '33429',
    DB_HOST: '127.0.0.1',
    DB_USER: 'root',
    DB_PASS: password,
    DB_CA: '',
    LOCAL_KEY: 'none',
  })
  const driver = await import('../server/db.mjs')
  pool = driver.pool
  const db = driver.db
  await import('../server/migrate.mjs')
  const { testKey } = await import('../server/seed.mjs')
  const { app } = await import('../server/app.mjs')
  const a = request.agent(app)
  const output = {
    database: (await db('SELECT VERSION() v'))[0].v,
    migrations: await db('SELECT version FROM migrations'),
    cases: [],
  }
  for (const path of ['init', 'products?q=hdmi', 'products/1', 'nearby?km=2&category=1']) {
    const r = await a.get('/api/' + path).expect(200)
    const n = (r.body.items || r.body.offers || r.body.stores || r.body).length
    assert(n > 0)
    output.cases.push({ path, n })
  }
  await a
    .post('/api/auth/login')
    .set('x-cerca', '1')
    .send({ email: 'comerciante@demo.test', password: testKey })
    .expect(200)
  const before = (await a.get('/api/business').expect(200)).body.items[0]
  await a
    .post('/api/business/edit')
    .set('x-cerca', '1')
    .send({ changes: [{ id: before.id, cents: 3456, stock: 'Agotado' }] })
    .expect(200)
  const check = (await a.get('/api/products/1').expect(200)).body.offers.find((o) => o.id === 1)
  assert.equal(check.cents, 3456)
  assert.equal(check.status, 'Agotado')
  output.cases.push({ path: 'business/edit', cents: check.cents, status: check.status })
  fs.writeFileSync('.runtime/results/mariadb.json', JSON.stringify(output, null, 2))
  console.log(output)
} finally {
  if (pool) await pool.end()
  if (conn) {
    await conn.query('SHUTDOWN')
    await conn.end()
  } else if (instance.exitCode === null) instance.kill()
}
