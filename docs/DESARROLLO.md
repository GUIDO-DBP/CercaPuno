# Guía de desarrollo de CercaPuno

## Entorno local

El [inicio rápido](../README.md) es la vía recomendada en Windows. `npm run setup` busca `mysqld` en `PATH` y en las ubicaciones habituales bajo `ProgramFiles`. Para indicar otro ejecutable de MySQL 8 desde PowerShell, reemplaza la ruta de ejemplo antes de iniciar la configuración.

```powershell
$env:MYSQLD = 'D:\MySQL\bin\mysqld.exe'
npm.cmd run setup
```

Si necesitas una segunda copia, define ambos puertos libres **antes de preparar ese clon**.

```powershell
$env:CERCAPUNO_DB_PORT = '33437'
$env:PORT = '4188'
npm.cmd run setup
```

La instancia automática escucha en la interfaz local. Se crea un usuario con permisos sobre `cercapuno_demo` y contraseñas aleatorias. El identificador de la instancia se guarda en `.runtime/instance`. El lanzador verifica el directorio de datos antes de migrar. Si encuentra otra configuración o datos sin identificador, interrumpe el arranque. Conserva juntos `.env` y `.runtime`. No copies estos archivos entre compañeros.

Al repetir la configuración se aplican las migraciones pendientes. La carga de demostración comprueba la presencia de usuarios y productos antes de insertar los datos en una transacción. No restablece contraseñas, ofertas ni el historial de una instalación existente. Si olvidaste la clave de una cuenta ficticia, solicita su recuperación local y abre `.runtime/recuperacion.eml` con un lector de correo. El enlace es privado y de un solo uso.

Ctrl+C detiene el proceso web. El servidor MySQL privado sigue disponible para el siguiente arranque. Tras reiniciar el equipo puedes levantar solo la base con `node scripts/local.mjs --db` y usar `npm run dev`. Para una modificación de dependencias conserva sincronizados `package.json` y `package-lock.json`.

## MySQL administrado por separado

Usa esta opción en un clon sin configuración automática. Crea una base **nueva** con nombre terminado en `_demo` y un usuario exclusivo con permisos sobre ese esquema, incluidas vistas. El siguiente ejemplo genera una contraseña en MySQL 8.4. Guárdala de forma privada. Si la base o la cuenta ya existen, detente y elige otros nombres.

```sql
CREATE DATABASE cercapuno_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'cerca'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT ALL ON cercapuno_demo.* TO 'cerca'@'localhost';
```

Copia `.env.example` como `.env`. Configura `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASS`. Usa `DB_CA` para un certificado de confianza o `LOCAL_KEY` para la clave pública de MySQL en demostración sobre 127.0.0.1. Mantén `DEMO=true`. Ejecuta estos comandos desde la raíz del proyecto.

```sh
npm ci
npm run migrate
npm run seed
npm run build
npm start
```

`server/migrate.mjs` ejecuta los archivos SQL en orden y registra cada uno en `migrations`. La instalación de perfiles se completa desde Node. Ejecutar solo el SQL deja las definiciones incompletas. Crea una migración nueva para cada cambio de esquema. Haz una copia de respaldo antes de migrar una base con datos y evita migraciones simultáneas.

En producción se requiere `NODE_ENV=production`, `DEMO=false`, base sin sufijo `_demo` y `APP_ORIGIN` HTTPS. Se omiten los lanzadores y la carga ficticia. Configura SMTP y el remitente para recuperación de cuentas. Para promover una cuenta ya registrada existe `node scripts/admin.mjs correo`. El proyecto se entrega para desarrollo local, sin un despliegue de producción configurado.

## Arquitectura y catálogo

- [Arquitectura](diagramas/arquitectura.svg) y [modelo de datos](diagramas/modelo.svg). Express sirve la API bajo `/api` y el cliente compilado desde `dist`. En desarrollo usa Vite como middleware. Las imágenes de demostración se encuentran en `public/demo`. Las subidas validadas se convierten a WebP y quedan en MySQL.
- [Búsqueda](diagramas/busqueda.svg). `products` identifica una variante. `families` y `attributes` definen los tipos, unidades, opciones y prioridades. `product_profiles` y `product_values` vinculan cada ficha con sus valores. La muestra usa `server/items.txt` y `server/demo-details.txt`. Una búsqueda como `RAM DDR4 8 GB 3200 MHz` consulta las características de la ficha.
- [Disponibilidad](diagramas/disponibilidad.svg). `offers` separa el precio, comercio y estado del artículo. El plazo de confirmación es de 72 horas por defecto. La comparación de ofertas se limita a una ficha. La comparación técnica admite entre dos y cuatro variantes compatibles.
- [Roles](diagramas/casos.svg). Cada organización controla sus tiendas, borradores y ofertas. Los cambios a fichas compartidas pasan por revisión. El registro de auditoría conserva las decisiones. Las plantillas Pro por tipo se descargan desde **Mis productos → Importar XLSX o CSV**.
- La PWA ofrece un aviso sin conexión. Las teselas requieren red y conservan la atribución a [OpenStreetMap y colaboradores](https://www.openstreetmap.org/copyright). No se precargan para uso sin conexión. Las ilustraciones sintéticas de muestra se generaron con OpenAI. Se conservan los avisos de fuentes, iconos y Leaflet en [public/licencias](../public/licencias/).

## Verificación

La suite `npm run test:all` necesita Node.js 24, npm, MySQL 8, Chrome y conectividad para la cartografía. Usa `.runtime/test`, el puerto MySQL 33428, el HTTP 4181 y esquemas de ensayo independientes. No la ejecutes en paralelo con otra suite. Los archivos de resultados y los perfiles de navegador se excluyen de Git.

| Comando | Cobertura |
|---|---|
| `npm test` | API, roles, planes, archivos, filtros y persistencia |
| `npm run e2e` | Flujos de consumidor, comerciante, administración y PWA |
| `node tests/maps.mjs` | Mapa, selección, ubicación e importación |
| `node tests/visual.mjs` | Vistas adaptables, teclado, movimiento reducido y entorno de producción simulado |
| `node tests/specs.mjs` | Atributos, filtros técnicos, borradores, correcciones y galerías |

Para ejecutar las pruebas de navegador por separado, compila primero con `npm run build`. Con la aplicación local activa, `node tests/accessibility.mjs` y `node tests/performance.mjs` generan informes adicionales. Si cambiaste el puerto, define `PORT` en la terminal de pruebas. El ensayo opcional `node tests/maria.mjs` requiere Windows, el puerto 33429 y `MARIA_BIN` apuntando al directorio de binarios de MariaDB.
