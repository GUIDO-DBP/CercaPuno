// Solo propuestas explícitas. Nunca sustituir identificadores, capacidades o marcas.
const corrections = new Map(
  Object.entries({
    cabel: 'cable',
    cabke: 'cable',
    cavle: 'cable',
    hdim: 'hdmi',
    hmdi: 'hdmi',
    audifno: 'audifono',
    audifnos: 'audifonos',
    audifonoz: 'audifonos',
    bluethoot: 'bluetooth',
    bluetoth: 'bluetooth',
    blutooth: 'bluetooth',
    protoborad: 'protoboard',
    protobord: 'protoboard',
    organisador: 'organizador',
    organziador: 'organizador',
    tecaldo: 'teclado',
    cargdor: 'cargador',
  }),
)
export function spelling(q) {
  const alt = q
    .split(' ')
    .map((k) => corrections.get(k) || k)
    .join(' ')
  return alt !== q ? alt : null
}
export function variants(word) {
  const alias = [
    ['raton', 'mouse'],
    ['auriculares', 'audifono', 'audifonos', 'cascos'],
    ['adaptador', 'convertidor'],
    ['portatil', 'laptop'],
    ['lapicero', 'boligrafo'],
    ['altavoz', 'parlante'],
    ['taper', 'recipiente'],
    ['pendrive', 'memoria usb'],
    ['organizador', 'organizadores'],
  ]
  return alias.find((group) => group.includes(word)) || [word]
}
