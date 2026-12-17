import fs from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createConnection } from 'node:net'
import { randomBytes } from 'node:crypto'
import mysql from 'mysql2/promise'
import { setTimeout as wait } from 'node:timers/promises'
import { findMySQL } from './mysql.mjs'

const host = '127.0.0.1'
const marker = '.runtime/instance'
const dir = resolve('.runtime/mysql')
function portOf(value) {
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error('Usa un puerto local entre 1024 y 65535.')
  return port
}
function occupied(port) {
  return new Promise((ok, reject) => {
    const socket = createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      ok(true)
    })
    socket.once('error', (e) => (e.code === 'ECONNREFUSED' ? ok(false) : reject(e)))
  })
}
function initialize(bin, args, port, web) {
  if (fs.existsSync(dir) || fs.existsSync('.env'))
    throw Error('Ya hay datos o configuración sin identificador local. No se modificaron. Revisa el README.')
  fs.mkdirSync('.runtime', { recursive: true, mode: 0o700 })
  const pass = randomBytes(24).toString('hex')
  const init = resolve('.runtime/initialize.sql')
  fs.writeFileSync(
    init,
    [
      "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + randomBytes(32).toString('hex') + "';",
      'CREATE DATABASE cercapuno_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
      "CREATE USER 'cerca'@'localhost' IDENTIFIED BY '" + pass + "';",
      "GRANT ALL ON cercapuno_demo.* TO 'cerca'@'localhost';",
    ].join('\n') + '\n',
    { flag: 'wx', mode: 0o600 },
  )
  try {
    const r = spawnSync(bin, [...args, '--initialize-insecure', '--init-file=' + init], {
      stdio: 'inherit',
      windowsHide: true,
    })
    if (r.status !== 0)
      throw r.error || Error('MySQL no pudo preparar los datos. Revisa los mensajes anteriores.')
  } finally {
    fs.unlinkSync(init)
  }
  fs.writeFileSync(
    '.env',
    [
      'DB_HOST=' + host,
      'DB_PORT=' + port,
      'DB_NAME=cercapuno_demo',
      'DB_USER=cerca',
      'DB_PASS=' + pass,
      'DEMO=true',
      'PORT=' + web,
      '',
    ].join('\n'),
    { flag: 'wx', mode: 0o600 },
  )
  fs.writeFileSync(marker, String(port), { flag: 'wx', mode: 0o600 })
}
async function start() {
  const bin = findMySQL()
  const fresh = !fs.existsSync(marker)
  if (process.env.NODE_ENV === 'production' || (fresh && fs.existsSync('.env')))
    throw Error(
      'Configuración propia detectada. Usa npm start con tu base preparada. Consulta docs/DESARROLLO.md.',
    )
  if (!fresh) {
    if (!fs.existsSync('.env') || !fs.existsSync(dir + '/public_key.pem'))
      throw Error('Falta .env o parte de .runtime. Recupera ambos del mismo entorno. No se recreará la base.')
    process.loadEnvFile()
  }
  const port = portOf(fresh ? process.env.CERCAPUNO_DB_PORT || 33427 : fs.readFileSync(marker, 'utf8').trim())
  const web = portOf(process.env.PORT || 4180)
  if (port === web) throw Error('El servidor web y MySQL requieren puertos distintos.')
  const args = [
    '--no-defaults',
    '--datadir=' + dir,
    '--mysqlx=OFF',
    '--bind-address=' + host,
    '--port=' + port,
    '--innodb-buffer-pool-size=64M',
    '--skip-log-bin',
    '--console',
  ]
  const running = await occupied(port)
  if (fresh) {
    if (running)
      throw Error(
        'El puerto ' + port + ' está ocupado. Define CERCAPUNO_DB_PORT antes de configurar la copia.',
      )
    if (
      Object.keys(process.env).some((k) => /^DB_(HOST|PORT|NAME|USER|PASS|CA)$|^LOCAL_KEY$/.test(k)) ||
      process.env.DEMO === 'false'
    )
      throw Error(
        'Hay variables de conexión externas en la terminal. Abre una terminal sin ajustes de BD para la instalación automática.',
      )
    initialize(bin, args, port, web)
    process.loadEnvFile()
  }
  const env = process.env
  if (
    env.DB_NAME !== 'cercapuno_demo' ||
    env.DB_HOST !== host ||
    env.DB_USER !== 'cerca' ||
    !env.DB_PASS ||
    env.DB_PORT !== String(port) ||
    env.DEMO !== 'true' ||
    env.NODE_ENV === 'production' ||
    env.DB_CA ||
    env.LOCAL_KEY
  )
    throw Error('La configuración no corresponde a la instancia local de demostración.')
  if (!running) {
    const fd = fs.openSync('.runtime/mysql.log', 'a')
    const child = spawn(bin, args, { detached: true, windowsHide: true, stdio: ['ignore', fd, fd] })
    fs.closeSync(fd)
    child.unref()
    for (let i = 0; i < 60 && child.exitCode === null; i++) {
      await wait(500)
      if (await occupied(port)) break
    }
  }
  let connection
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user: env.DB_USER,
      password: env.DB_PASS,
      database: env.DB_NAME,
      serverPublicKey: fs.readFileSync(dir + '/public_key.pem'),
    })
    const [[row]] = await connection.query('SELECT @@datadir AS location')
    if (fs.realpathSync(row.location) !== fs.realpathSync(dir)) throw Error()
  } catch {
    throw Error(
      'No se pudo verificar la instancia MySQL de esta carpeta en ' +
        port +
        '. Revisa el puerto, .env y .runtime/mysql.log.',
    )
  } finally {
    await connection?.end()
  }
  if (process.argv.includes('--db')) return
  const { pool, db } = await import('../server/db.mjs')
  let serving = false
  try {
    await import('../server/migrate.mjs')
    if (!(await db('SELECT id FROM users LIMIT 1')).length) await import('../server/seed.mjs')
    if (process.argv.includes('--setup')) {
      console.log('Base local lista. Consulta las cuentas de prueba en README.md.')
      return
    }
    const url = 'http://' + host + ':' + web
    if (await occupied(web)) {
      const response = await fetch(url + '/api/init', { signal: AbortSignal.timeout(2000) }).catch(() => null)
      if (!(await response?.json().catch(() => null))?.demo)
        throw Error('Otro servicio ocupa el puerto ' + web + '. Cambia PORT en .env.')
      console.log('CercaPuno ya está activo en ' + url)
    } else {
      if (!fs.existsSync('dist/index.html')) throw Error('Falta compilar. Ejecuta npm run build.')
      await import('../server/start.mjs')
      serving = true
      if (!process.argv.includes('--open')) return
      for (let i = 0; i < 40 && !(await occupied(web)); i++) await wait(100)
    }
    if (process.argv.includes('--open') && process.platform === 'win32') {
      const browser = spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true })
      browser.on('error', () => console.log('Abre ' + url + ' en tu navegador.'))
      browser.unref()
    }
  } finally {
    if (!serving) await pool.end()
  }
}
start().catch((error) => {
  console.error('CercaPuno · ' + error.message)
  process.exitCode = 1
})
