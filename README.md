# CercaPuno

<img src="public/identidad/B-firma.svg" alt="Logotipo de CercaPuno" width="210">

Encuentra productos en comercios de Puno, compara sus características y precios y consulta la disponibilidad antes de desplazarte.

![Buscador de productos y categorías de CercaPuno](docs/inicio.jpg)

## Qué puedes hacer

- Buscar por marca, modelo o especificaciones como **RAM DDR4 8 GB 3200 MHz**.
- Comparar hasta cuatro productos compatibles y consultar las ofertas de cada establecimiento.
- Ver comercios en el mapa, filtrar por distancia y guardar favoritos.
- Publicar productos, guardar borradores y actualizar precios y disponibilidad. El plan Pro admite importación CSV y XLSX.
- Revisar altas, calidad de fichas y correcciones desde el panel administrativo.

El cliente usa React, TypeScript, Vite y Leaflet. La API usa Node.js, Express y MySQL. La aplicación incluye una PWA y una demostración local con datos ficticios.

## Empezar en Windows

Necesitas acceso al repositorio, Git, Node.js 24 con npm y MySQL Server 8.4. Para las pruebas de navegador instala Google Chrome. La primera instalación necesita acceso a npm. El mapa carga las calles desde OpenStreetMap.

```powershell
git clone https://github.com/GUIDO-DBP/CercaPuno.git
cd CercaPuno
```

1. Abre **00-Configurar.cmd**. Instala las dependencias, crea la configuración privada y prepara MySQL.
2. Abre **01-Iniciar.cmd**. Compila el cliente, inicia la aplicación y abre [CercaPuno local](http://127.0.0.1:4180). Conserva la ventana abierta durante el uso.

En los siguientes arranques basta el segundo lanzador. También puedes usar **Iniciar.cmd** desde un clon nuevo.

### Desde la terminal

```powershell
npm.cmd ci
npm.cmd run setup
npm.cmd run build
npm.cmd run local
```

Abre [127.0.0.1:4180](http://127.0.0.1:4180). Para trabajar con recarga automática, detén el servidor web con Ctrl+C y ejecuta `npm.cmd run dev`. MySQL permanece activo en el puerto local 33427.

La instalación automática crea **su propia instancia** en `.runtime/mysql`. Deja que el lanzador genere `.env`. Si usas otra ruta de MySQL, un puerto ocupado o una base gestionada por separado, consulta la [guía técnica](docs/DESARROLLO.md).

## Cuentas de demostración

| Perfil | Correo |
|---|---|
| Consumidor | `consumidor@demo.test` |
| Comerciante | `comerciante@demo.test` |
| Administración | `admin@demo.test` |

La contraseña inicial se genera en cada instalación. Consulta `.runtime/clave-demo.txt` en tu equipo. Conserva en privado ese archivo, `.env` y toda la carpeta `.runtime`. Estas cuentas solo sirven para desarrollo local.

La muestra incluye **64 productos, 130 ofertas y 10 tiendas ficticias**. Las especificaciones y las imágenes son ilustrativas. Los contactos son simulados y los planes no generan cobros.

## Pruebas

```powershell
npm.cmd test
npm.cmd run test:all
```

El primer comando prueba la API y MySQL. El segundo compila y ejecuta la suite completa, incluida la API. Usa puertos independientes y guarda los resultados en `.runtime/results`. Ejecuta una sola suite a la vez.

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/` | Interfaz pública, mapas y paneles |
| `server/` | API, permisos, catálogo y datos de muestra |
| `migrations/` | Esquema y relaciones de MySQL |
| `scripts/` | Configuración local y utilidades |
| `public/` | Imágenes, identidad, plantillas y PWA |
| `tests/` | Pruebas de API, navegador y accesibilidad |
| `docs/` | [Arquitectura, base de datos y pruebas](docs/DESARROLLO.md) |

## Colaborar

Usa `main` como rama estable. Para cada mejora, crea una rama desde una copia actualizada.

```powershell
git switch main
git pull --ff-only origin main
git switch -c mejora/filtros
# Edita los archivos y prueba el cambio.
npm.cmd run test:all
git status --short
git add -p
git diff --cached
git commit -m "feat: mejora los filtros de productos"
git push -u origin mejora/filtros
```

Usa `git add ruta/del/archivo` para incluir archivos nuevos. En GitHub abre **Pull requests → New pull request**, elige tu rama como origen y `main` como destino. Describe el cambio, las pruebas y cualquier migración. Solicita revisión antes de integrar.
