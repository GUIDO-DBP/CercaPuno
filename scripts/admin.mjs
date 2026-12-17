import { db, pool, tx, email, prod, main } from '../server/db.mjs'
if (!prod || !main(import.meta.url))
  throw Error('Se requiere el entorno de producción y una cuenta previamente registrada')
const address = email.parse(process.argv[2])
await tx(async (q) => {
  const [user] = await q("SELECT id FROM users WHERE email=? AND role='consumidor' AND active=1 FOR UPDATE", [
    address,
  ])
  if (!user) throw Error('Comprueba la cuenta de consumidor')
  await q("UPDATE users SET role='admin' WHERE id=?", [user.id])
  await q('DELETE FROM sessions WHERE user_id=?', [user.id])
  await q(
    "INSERT INTO audit_logs(user_id,action,target,reason) VALUES (?,'Alta administrativa',?,'Consola del operador')",
    [user.id, user.id],
  )
})
await pool.end()
