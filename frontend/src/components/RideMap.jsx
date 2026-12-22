import { useEffect, useRef } from 'react'
import { Marker } from 'maplibre-gl'
import { useLive } from '../lib/live'
import { onFrame, shownKm } from '../lib/motion'
import { lineAhead, placeAt, stopsDone, turnTowards } from '../lib/route'
import { binSolids, truckSolids } from '../lib/solids'
import { YARD, collection, line, nightStyle } from '../lib/mapStyle'
import { TRUCKS, fillColor, pct, placeName } from '../lib/format'
import { setData, useMap } from './useMap'

const YELLOW = '#ffd23f'
const EMPTY = collection([])
const PARKED_HEADING = 118
const SIDE_VIEW = 24 // the camera sits a little to one side, so the truck's shape shows
const TURN_MS = 700 // how lazily the camera swings round behind the truck
const LABEL_RANGE_KM = 2.5

const solidPaint = {
  'fill-extrusion-color': ['get', 'color'],
  'fill-extrusion-base': ['get', 'base'],
  'fill-extrusion-height': ['get', 'top'],
}

function kmBetween([lng1, lat1], [lng2, lat2]) {
  return 111 * Math.hypot(lat2 - lat1, (lng2 - lng1) * Math.cos(lat1 * Math.PI / 180))
}

export default function RideMap({ truckId, route }) {
  const { binById } = useLive()
  const bins = useRef(binById)
  bins.current = binById
  const heading = useRef(PARKED_HEADING)
  const { container, map, error } = useMap(nightStyle, {
    center: YARD, zoom: 17.3, pitch: 64, bearing: PARKED_HEADING, maxPitch: 70, minZoom: 14, maxZoom: 18.5,
    dragPan: false, dragRotate: false, keyboard: false, scrollZoom: { around: 'center' }, touchZoomRotate: { around: 'center' },
    doubleClickZoom: false, maxTileCacheSize: 30, // the truck never goes back far, so old tiles can be dropped
  })

  useEffect(() => {
    if (!map) return
    const buildings = map.getStyle().layers.find(l => l.type === 'fill-extrusion')?.id
    const layout = { 'line-cap': 'round', 'line-join': 'round' }
    for (const source of ['route', 'ahead', 'bins', 'truck']) setData(map, source, EMPTY)
    map.addLayer({ id: 'route', source: 'route', type: 'line', layout, paint: { 'line-color': '#8d8451', 'line-width': 9 } }, buildings)
    map.addLayer({ id: 'ahead', source: 'ahead', type: 'line', layout, paint: { 'line-color': YELLOW, 'line-width': 11 } }, buildings)
    map.addLayer({ id: 'bins', source: 'bins', type: 'fill-extrusion', paint: solidPaint })
    map.addLayer({ id: 'truck', source: 'truck', type: 'fill-extrusion', paint: solidPaint })
  }, [map])

  useEffect(() => {
    if (!map) return undefined
    const show = (point, bearing) => {
      map.getSource('truck').setData(collection(truckSolids(point, bearing, TRUCKS[truckId].bright)))
      map.jumpTo({ center: point, bearing: heading.current - SIDE_VIEW, padding: { top: map.getContainer().clientHeight * 0.25 } })
    }
    if (!route) {
      map.getSource('route').setData(EMPTY)
      map.getSource('ahead').setData(EMPTY)
      map.getSource('bins').setData(EMPTY)
      heading.current = PARKED_HEADING
      show(YARD, PARKED_HEADING)
      return undefined
    }

    map.getSource('route').setData(line(route.points))
    heading.current = placeAt(route, shownKm(route.truckId, route.id)).heading

    const stops = route.stops.slice(0, -1).map(({ id }) => {
      const { longitude, latitude } = bins.current[id]
      const node = document.createElement('div')
      node.className = 'stop-sign'
      const marker = new Marker({ element: node, anchor: 'top', offset: [0, 12] }).setLngLat([longitude, latitude]).addTo(map)
      return { id, node, marker, at: [longitude, latitude] }
    })

    const steady = matchMedia('(prefers-reduced-motion: reduce)').matches
    let slow = 0
    const stopFrames = onFrame(passed => {
      const driven = shownKm(route.truckId, route.id)
      const place = placeAt(route, driven)
      if (!steady) heading.current = turnTowards(heading.current, place.heading, 1 - Math.exp(-passed / TURN_MS))
      show(place.point, place.heading)

      slow -= passed
      if (slow > 0) return
      slow = 120
      map.getSource('ahead').setData(line(lineAhead(route, driven)))
      const done = stopsDone(route, driven)
      map.getSource('bins').setData(collection(stops.flatMap(({ id, at }) => {
        const fill = bins.current[id].current_fill_pct
        return binSolids(at, fill, fillColor(fill))
      })))
      stops.forEach(({ id, node, at }, i) => {
        const bin = bins.current[id]
        node.textContent = `${placeName(bin)} ${i < done ? 'emptied' : pct(bin.current_fill_pct)}`
        node.hidden = kmBetween(at, place.point) > LABEL_RANGE_KM
      })
    })
    return () => { stopFrames(); stops.forEach(s => s.marker.remove()) }
  }, [map, truckId, route])

  return (
    <div className="ride-map">
      <div ref={container} className="fill" />
      {error && <p className="map-error">The map could not load. Check your internet connection.</p>}
    </div>
  )
}
