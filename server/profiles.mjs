// Cada familia pertenece a una categoría. ! obligatorio, ? opcional, resto recomendado.
const definitions = {
  tipo: 'Tipo',
  material: 'Material',
  color: 'Color',
  medidas: 'Dimensiones',
  uso: 'Uso recomendado',
  incluye: 'Contenido del paquete',
  compatible: 'Compatibilidad',
  variante: 'Variante',
  conexion: 'Conectividad',
  microfono: 'Micrófono|?',
  cancelacion: 'Cancelación de ruido|?',
  horas: 'Autonomía|h',
  puerto: 'Conector',
  longitud: 'Longitud|m',
  hdmi: 'Versión HDMI|1.4/2.0/2.1',
  resolucion: 'Resolución máxima',
  hz: 'Frecuencia máxima|Hz',
  tecnologia: 'Tipo de teclado|Mecánico/Membrana/Óptico',
  formato: 'Formato|60%/65%/75%/80%/96%/100%',
  teclas: 'Número de teclas|teclas',
  switch: 'Tipo de switch',
  luz: 'Retroiluminación|?',
  distribucion: 'Distribución',
  gb: 'Capacidad|GB',
  ddr: 'Generación|DDR3/DDR4/DDR5',
  mhz: 'Frecuencia|MHz',
  modulo: 'Formato|DIMM/SO-DIMM',
  latencia: 'Latencia',
  voltaje: 'Voltaje|V',
  corriente: 'Corriente|A',
  potencia: 'Potencia|W',
  protocolo: 'Protocolo de carga',
  bateria: 'Capacidad|mAh',
  pantalla: 'Pantalla|pulgadas',
  ram: 'Memoria RAM|GB',
  interfaz: 'Interfaz',
  puntos: 'Puntos de conexión|puntos',
  resistencia: 'Resistencia|Ω',
  cantidad: 'Unidades|unidades',
  litros: 'Capacidad|L',
  tamano: 'Tamaño',
  hojas: 'Número de hojas|hojas',
  papel: 'Tipo de papel',
  rayado: 'Rayado|Cuadriculado/Rayado/Blanco/Punteado',
  union: 'Encuadernación',
  tinta: 'Tinta',
  cierre: 'Cierre',
  rango: 'Rango',
  punta: 'Punta|mm',
  diametro: 'Diámetro|cm',
  plegable: 'Plegable|?',
  base: 'Fijación',
  bandas: 'Bandas',
  alcance: 'Alcance|m',
  acabado: 'Acabado',
  antenas: 'Antenas|unidades',
}
const presets = [
  [1, 'Cables HDMI', '!longitud !hdmi resolucion hz puerto compatible'],
  [1, 'Audífonos', '!tipo !conexion microfono horas cancelacion compatible color'],
  [1, 'Ratones', '!conexion tipo color compatible ?incluye'],
  [1, 'Teclados', '!tecnologia !formato teclas switch conexion luz distribucion compatible color'],
  [1, 'Adaptadores', '!puerto interfaz acabado compatible'],
  [1, 'Memorias RAM', '!gb !ddr mhz modulo latencia voltaje compatible'],
  [1, 'Memorias USB', '!gb puerto interfaz color'],
  [1, 'Cargadores', '!potencia !puerto voltaje corriente protocolo compatible color'],
  [1, 'Parlantes', '!conexion potencia horas color'],
  [1, 'Cámaras web', '!resolucion conexion base microfono'],
  [1, 'Portátiles', '!pantalla ram gb acabado'],
  [1, 'Discos SSD', '!gb interfaz tamano tipo'],
  [1, 'Cables USB', '!longitud !puerto uso color'],
  [1, 'Mandos', '!conexion tipo compatible color'],
  [1, 'Routers', '!bandas antenas interfaz color'],
  [1, 'Baterías externas', '!bateria puerto potencia color'],
  [2, 'Protoboards', '!puntos tipo medidas color compatible'],
  [2, 'Multímetros', '!tipo uso color incluye ?rango'],
  [2, 'Placas de desarrollo', '!tipo voltaje puerto compatible color ?corriente'],
  [2, 'Cables jumper', '!puerto longitud uso color'],
  [2, 'Diodos LED', '!tipo color corriente medidas ?voltaje'],
  [2, 'Resistencias', '!resistencia potencia cantidad tipo'],
  [2, 'Motores', '!tipo voltaje corriente medidas'],
  [2, 'Sensores', '!tipo voltaje rango compatible'],
  [3, 'Soportes de teléfono', '!material plegable color compatible'],
  [3, 'Fundas de portátil', '!material tamano cierre color'],
  [3, 'Fundas de teléfono', '!material color compatible tipo'],
  null,
  [3, 'Alfombrillas', '!material medidas acabado color'],
  [3, 'Soportes de portátil', '!material plegable compatible color'],
  [3, 'Trípodes', '!base material color uso'],
  [3, 'Relojes', '!conexion horas compatible color'],
  [7, 'Esponjas', '!material medidas uso cantidad'],
  [7, 'Guantes', '!material tamano color incluye'],
  [7, 'Paños', '!material medidas uso color'],
  [7, 'Cepillos', '!material uso color tipo'],
  [7, 'Baldes', '!litros material color uso'],
  [7, 'Escobas', '!material longitud uso tipo'],
  [7, 'Recogedores', '!material tipo color uso'],
  [7, 'Pulverizadores', '!litros material uso color'],
  [6, 'Tazas', '!material litros color uso'],
  [6, 'Recipientes', '!litros !material medidas tamano cierre color uso'],
  [6, 'Tablas de cocina', '!material medidas uso tipo'],
  [6, 'Batidores', '!material longitud uso tipo'],
  [6, 'Espátulas', '!material longitud color uso'],
  [6, 'Coladores', '!material diametro tipo uso'],
  [6, 'Jarras', '!material litros color uso'],
  [6, 'Sartenes', '!material diametro color uso'],
  [5, 'Cuadernos', '!hojas !rayado tamano papel union material color'],
  [5, 'Bolígrafos', '!tinta punta material tipo'],
  [5, 'Organizadores', '!material medidas uso tipo'],
  [5, 'Notas adhesivas', '!hojas tamano papel color'],
  [5, 'Lápices', '!material tipo uso color'],
  [5, 'Tijeras', '!material longitud color uso'],
  [5, 'Grapadoras', '!compatible tipo color material'],
  [5, 'Clips', '!material tamano color uso'],
  [4, 'Lámparas', '!tipo potencia material color'],
  [4, 'Canastas', '!material medidas uso color'],
  [4, 'Cojines', '!material medidas color uso'],
  [4, 'Floreros', '!material medidas acabado uso'],
  [8, 'Botellas', '!litros material cierre color'],
  [8, 'Cintas métricas', '!longitud material tipo color'],
  [8, 'Linternas', '!tipo material color alcance'],
  [8, 'Paraguas', '!diametro material tipo color'],
]
export const familyName = (index) => (index === 27 ? 'Audífonos' : presets[index][1])
export async function installProfiles(q) {
  for (const [category, name, codes] of presets.filter(Boolean)) {
    const family = await q('INSERT INTO families(category_id,name) VALUES (?,?)', [category, name])
    const group = name === 'Audífonos' ? [category, 3] : [category]
    for (const cat of group) {
      const family_id =
        cat === category
          ? family.insertId
          : (await q('INSERT INTO families(category_id,name) VALUES (?,?)', [cat, name])).insertId
      const rows = (codes + ' ?variante' + (codes.includes('incluye') ? '' : ' ?incluye'))
        .split(' ')
        .map((key) => {
          const code = key.replace(/^[!?]/, ''),
            [label, format = ''] = definitions[code].split('|')
          const kind = !format
            ? 'text'
            : format === '?'
              ? 'boolean'
              : format.includes('/')
                ? 'select'
                : 'number'
          const choices = code === 'modulo' ? ['DIMM', 'SO-DIMM'] : kind === 'select' ? format.split('/') : []
          return [
            family_id,
            code,
            label,
            kind,
            kind === 'number' ? format : '',
            JSON.stringify(choices),
            key.startsWith('!') ? 'required' : key.startsWith('?') ? 'optional' : 'recommended',
          ]
        })
      await q('INSERT INTO attributes(family_id,code,label,kind,unit,choices,priority) VALUES ?', [rows])
    }
  }
}
