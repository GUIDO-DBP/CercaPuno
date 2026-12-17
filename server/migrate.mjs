import { pool, db, tx, main, demo } from './db.mjs'
import fs from 'node:fs'
await db(
  'CREATE TABLE IF NOT EXISTS migrations(version VARCHAR(100) PRIMARY KEY, demo BOOLEAN NOT NULL, applied TIMESTAMP DEFAULT CURRENT_TIMESTAMP)',
)
const done = await db('SELECT * FROM migrations')
if (done.some((r) => !!r.demo !== demo)) throw Error('Entorno incorrecto')
for (const f of fs
  .readdirSync('migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  if (done.some((r) => r.version === f)) continue
  for (const sql of fs
    .readFileSync('migrations/' + f, 'utf8')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    await db(sql)
  await tx(async (q) => {
    if (f === '006_fichas.sql') await (await import('./profiles.mjs')).installProfiles(q)
    await q('INSERT INTO migrations(version,demo) VALUES (?,?)', [f, demo])
  })
  console.log('Migración', f)
}
if (main(import.meta.url)) await pool.end()
