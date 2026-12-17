import { app } from './app.mjs'
import express from 'express'
import { resolve } from 'node:path'
import { prod, env, db, demo } from './db.mjs'
const [migration] = await db('SELECT demo FROM migrations LIMIT 1')
if (!migration || !!migration.demo !== demo) throw Error('Verifica las migraciones y el entorno')
if (!prod && process.argv.includes('--dev')) {
  const vite = await (
    await import('vite')
  ).createServer({
    server: {
      middlewareMode: true,
      fs: { deny: ['**/.env*', '**/.runtime/**', '**/.git/**', '**/server/**', '**/tests/**'] },
    },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
  app.get('/{*route}', (r, res) => res.sendFile(resolve('dist/index.html')))
}
app.listen(Number(env.PORT || 4180), prod ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('CercaPuno http://127.0.0.1:' + (env.PORT || 4180)),
)
