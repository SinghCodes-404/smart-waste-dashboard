import { useEffect, useRef } from 'react'
import { LngLatBounds, Marker } from 'maplibre-gl'
import { onFrame, shownKm } from '../lib/motion'
import { placeAt } from '../lib/route'
import { CITY, YARD, collection, line, nightStyle } from '../lib/mapStyle'
import { setData, useMap } from './useMap'

/** The whole trip from above, with a dot for the truck. */
export default function MiniMap({ route }) {
  const { container, map } = useMap(() => nightStyle({ labels: false }), { bounds: CITY, interactive: false, attributionControl: false })
  const dot = useRef(null)

  useEffect(() => {
    if (!map) return
    setData(map, 'route', collection([]))
    map.addLayer({ id: 'route', source: 'route', type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffd23f', 'line-width': 3 } })
    const node = document.createElement('div')
    node.className = 'mini-dot'
    dot.current = new Marker({ element: node, subpixelPositioning: true }).setLngLat(YARD).addTo(map)
  }, [map])

  useEffect(() => {
    if (!map) return undefined
    map.getSource('route').setData(route ? line(route.points) : collection([]))
    const bounds = route ? route.points.reduce((b, p) => b.extend(p), new LngLatBounds()) : CITY
    map.fitBounds(bounds, { padding: 22, duration: 0 })
    if (!route) { dot.current.setLngLat(YARD); return undefined }
    return onFrame(() => dot.current.setLngLat(placeAt(route, shownKm(route.truckId, route.id)).point))
  }, [map, route])

  return <div className="mini-map"><div ref={container} className="fill" /></div>
}
