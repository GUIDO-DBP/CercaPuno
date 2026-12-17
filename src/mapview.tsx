import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Map as MapIcon, List, ArrowUpRight } from 'lucide-react'
import { date, money, Status, useData, useApp, Loading, statuses } from './ui'
const center: L.LatLngTuple = [-15.8402, -70.0219]
const markerIcon = (text: string, active = false) =>
  L.divIcon({
    className: 'pin' + (active ? ' selected' : ''),
    html: '<span><b>' + text + '</b></span>',
    iconSize: [34, 34],
    iconAnchor: [17, 36],
  })
export default function MapView({ rows = [], selected, onPick, point, onMove, radius }: any) {
  const { coords, demo } = useApp(),
    host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null)
  const [failed, warn] = useState(false),
    [touch, activate] = useState(false)
  const callback = useRef(onPick)
  callback.current = onPick
  const locations = JSON.stringify(rows.map((o) => [o.id, o.lat, o.lng, o.cents]))
  const touchDevice = matchMedia('(pointer:coarse)').matches
  useEffect(() => {
    const m = L.map(host.current!, {
      zoomAnimation: false,
      fadeAnimation: false,
      scrollWheelZoom: false,
      dragging: !touchDevice,
      zoomControl: true,
      attributionControl: true,
    }).setView(point || center, 14)
    map.current = m
    m.attributionControl.setPrefix(false)
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      referrerPolicy: 'strict-origin-when-cross-origin',
    })
    layer.on('tileerror', () => warn(true)).addTo(m)
    const watcher = new ResizeObserver(() => {
      m.invalidateSize()
    })
    watcher.observe(host.current!)
    if (point) {
      const move = (e: any) => onMove([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)])
      const marker = L.marker(point, {
        draggable: true,
        icon: markerIcon('＋', true),
        title: 'Posición del local',
      }).addTo(m)
      marker.on('dragend', () => move({ latlng: marker.getLatLng() }))
      m.on('click', move)
      ;(m as any).editMarker = marker
    }
    return () => {
      watcher.disconnect()
      m.stop()
      m.remove()
      map.current = null
    }
  }, [])
  useEffect(() => {
    const m = map.current!
    if (touchDevice) {
      if (touch) m.dragging.enable()
      else m.dragging.disable()
    }
  }, [touch])
  useEffect(() => {
    if (point && point.every(Number.isFinite)) {
      const m = map.current!
      ;(m as any).editMarker.setLatLng(point)
      m.panTo(point, { animate: false })
    }
  }, [point?.join(',')])
  useEffect(() => {
    if (point) return
    const m = map.current!,
      group = L.layerGroup().addTo(m)
    if (!m.getPane('userPoint')) m.createPane('userPoint').style.zIndex = '610'
    L.circleMarker(coords, {
      pane: 'userPoint',
      interactive: false,
      radius: 7,
      color: '#fff',
      weight: 3,
      fillColor: '#1766dc',
      fillOpacity: 1,
    }).addTo(group)
    if (+radius > 0)
      L.circle(coords, { radius: radius * 1000, color: '#292929', weight: 1, fillOpacity: 0.06 }).addTo(group)
    const bounds = L.latLngBounds([])
    for (const o of rows) bounds.extend([o.lat, o.lng])
    const pins = L.layerGroup().addTo(group)
    function paint() {
      pins.clearLayers()
      const clusters: { xy: L.Point; indexes: number[] }[] = []
      rows.forEach((o, i) => {
        const xy = m.latLngToLayerPoint([o.lat, o.lng])
        const cluster = clusters.find((c) => c.xy.distanceTo(xy) < 32)
        if (cluster) cluster.indexes.push(i)
        else clusters.push({ xy, indexes: [i] })
      })
      for (const { indexes } of clusters) {
        const focused = indexes.find((i) => rows[i].id === selected)
        const i = focused ?? indexes[0],
          o = rows[i]
        const latlng: L.LatLngTuple = [o.lat, o.lng]
        if (indexes.length > 1 && m.getZoom() < m.getMaxZoom()) {
          const label = indexes.length + ' comercios. Acercar para verlos.'
          L.marker(latlng, {
            title: label,
            alt: label,
            icon: L.divIcon({
              className: 'cluster' + (focused !== undefined ? ' selected' : ''),
              html: '<b>' + indexes.length + '</b>',
              iconSize: [40, 40],
            }),
          })
            .addTo(pins)
            .on('click', () => m.setView(latlng, m.getZoom() + 1, { animate: false }))
          continue
        }
        const marker = L.marker(latlng, {
          title: o.name,
          alt: o.name,
          icon: markerIcon(String(i + 1), o.id === selected),
          zIndexOffset: o.id === selected ? 500 : 0,
        }).addTo(pins)
        const tip = document.createElement('span')
        tip.textContent = o.name + (o.cents ? ' · ' + money(o.cents) : '')
        marker
          .bindTooltip(tip, { direction: 'top', offset: [0, -34] })
          .on('click', () => callback.current?.(o.id))
        marker.getElement()?.setAttribute('data-shop', String(o.id))
        marker.getElement()?.setAttribute('aria-label', i + 1 + '. ' + o.name)
      }
    }
    const chosen = rows.find((o) => o.id === selected)
    if (chosen) {
      if (!m.getSize().x) m.invalidateSize()
      m.setView([chosen.lat, chosen.lng], m.getZoom(), { animate: false })
    } else if (bounds.isValid()) {
      if (m.distance(center, coords) < 6000) bounds.extend(coords)
      m.fitBounds(bounds, { padding: [45, 45], maxZoom: 15, animate: false })
    } else m.setView(center, 14)
    paint()
    m.on('zoomend', paint)
    return () => {
      m.off('zoomend', paint)
      group.remove()
    }
  }, [locations, selected, coords.join(','), radius])
  return (
    <div className="mapShell">
      <div ref={host} className="mapCanvas" role="region" aria-label="Mapa interactivo de Puno" />
      {touchDevice && (
        <button type="button" className="panButton" onClick={() => activate(!touch)}>
          {touch ? 'Desactivar arrastre' : 'Mover mapa'}
        </button>
      )}
      {failed && (
        <p role="status">
          No se cargó parte del mapa.{' '}
          {point ? 'Puedes indicar las coordenadas.' : 'Consulta las direcciones en la lista.'}
        </p>
      )}
      <small>
        {demo ? 'Demostración · Puntos ficticios · ' : ''}
        {point
          ? 'Toca el mapa o arrastra el marcador.'
          : 'Punto azul · Tu referencia. Distancias en línea recta.'}
      </small>
    </div>
  )
}
