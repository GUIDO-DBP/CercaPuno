import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { existsSync } from 'node:fs'

export function findMySQL() {
  const candidates = process.env.MYSQLD ? [process.env.MYSQLD] : ['mysqld']
  if (!process.env.MYSQLD && process.platform === 'win32' && process.env.ProgramFiles) {
    for (const version of ['8.4', '8.0']) {
      const file = join(process.env.ProgramFiles, 'MySQL', 'MySQL Server ' + version, 'bin', 'mysqld.exe')
      if (existsSync(file)) candidates.push(file)
    }
  }
  for (const bin of candidates) {
    const result = spawnSync(bin, ['--no-defaults', '--version'], { encoding: 'utf8', windowsHide: true })
    if (result.status === 0 && /Ver\s+8\./i.test(result.stdout) && !/mariadb/i.test(result.stdout)) return bin
  }
  throw Error(
    'Instala MySQL Server 8.4 o indica la ruta al ejecutable mysqld en la variable MYSQLD. Consulta el README.',
  )
}
