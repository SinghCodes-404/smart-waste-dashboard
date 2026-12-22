import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { Marker, NavigationControl } from 'maplibre-gl'
import { useLive } from '../lib/live'
import { onFrame, shownKm, shownSpeed } from '../lib/motion'
import { lineAhead, poseAt, turnTowards } from '../lib/route'
import { CAMPUS, CITY, YARD, collection, dayStyle, line } from '../lib/mapStyle'
import { TRUCKS, fillColor, pct, placeName } from '../lib/format'
import { firstLabel, setData, useMap } from './useMap'
import BinCard from './BinCard'

const REDRAW_LINE_MS = 60
const TURN_MS = 180
const EMPTY = collection([])

function element(tag, className, html, onClick) {
  const node = document.createElement(tag)
  node.className = className
  node.innerHTML = html
  if (onClick) node.addEventListener('click', event => { event.stopPropagation(); onClick() })
  return node
}

const truckHtml = ({ color, letter }) => `
  <svg width="26" height="44" viewBox="0 0 26 44">
    <rect x="3" y="14" width="20" height="28" rx="2.5" fill="${color}" stroke="#fff" stroke-width="2"/>
    <path d="M4 13V6.500Q4 2 8.500 2h9Q22 2 22 6.500V13Z" fill="${color}" stroke="#fff" stroke-width="2"/>
    <path d="M7 9.500Q7 6 9.500 6h7Q19 6 19 9.500Z" fill="#fff" opacity=".9"/>
  </svg><b>${letter}</b>`

export default function CityMap({ selected, onSelect }) {
  const { bins, trucks, routes } = useLive()
  const navigate = useNavigate()
  const { container, map, error } = useMap(dayStyle, { bounds: CITY, fitBoundsOptions: { padding: 24 }, dragRotate: false })
  const binMarkers = useRef({})
  const truckMarkers = useRef({})
  const card = useRef(null)
  const yard = useRef(null)

  // Things that stay on the map
  useEffect(() => {
    if (!map) return undefined
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    const clear = () => onSelect(null)
    map.on('click', clear)

    yard.current = element('div', 'yard-sign', 'Yard')
    const yardMarker = new Marker({ element: yard.current, anchor: 'bottom', offset: [0, -4] }).setLngLat(YARD).addTo(map)

    const labels = firstLabel(map)
    for (const id of Object.keys(TRUCKS)) {
      const { color } = TRUCKS[id]
      setData(map, `route-${id}`, EMPTY)
      setData(map, `ahead-${id}`, EMPTY)
      const layout = { 'line-cap': 'round', 'line-join': 'round' }
      map.addLayer({ id: `route-${id}`, source: `route-${id}`, type: 'line', layout, paint: { 'line-color': color, 'line-width': 4, 'line-opacity': 0.25 } }, labels)
      map.addLayer({ id: `ahead-${id}`, source: `ahead-${id}`, type: 'line', layout, paint: { 'line-color': color, 'line-width': 5 } }, labels)
    }
    return () => { yardMarker.remove(); binMarkers.current = {}; truckMarkers.current = {} }
  }, [map])

  // Bins
  useEffect(() => {
    if (!map) return
    for (const bin of bins) {
      let marker = binMarkers.current[bin.id]
      if (!marker) {
        const node = element('button', 'bin-marker', '<i></i>', () => onSelect(bin.id))
        marker = new Marker({ element: node }).setLngLat([bin.longitude, bin.latitude]).addTo(map)
        binMarkers.current[bin.id] = marker
      }
      const node = marker.getElement()
      node.setAttribute('aria-label', `${placeName(bin)}, ${pct(bin.current_fill_pct)} full`)
      node.classList.toggle('selected', bin.id === selected)
      node.firstChild.style.height = `${bin.current_fill_pct}%`
      node.firstChild.style.background = fillColor(bin.current_fill_pct)
    }
  }, [map, bins, selected])

  // How many trucks are parked
  useEffect(() => {
    if (!map || !trucks.length) return
    const parked = trucks.filter(t => t.status === 'idle').map(t => TRUCKS[t.id].letter)
    yard.current.textContent = parked.length ? `Yard (${parked.join(', ')} parked)` : 'Yard'
  }, [map, trucks])

  // Routes and moving trucks
  useEffect(() => {
    if (!map) return undefined
    const active = Object.values(routes)
    for (const id of Object.keys(TRUCKS)) {
      map.getSource(`route-${id}`).setData(routes[id] ? line(routes[id].points) : EMPTY)
      if (!routes[id]) {
        map.getSource(`ahead-${id}`).setData(EMPTY)
        truckMarkers.current[id]?.remove()
        delete truckMarkers.current[id]
      }
    }

    const headings = {}
    const draw = (redrawLines, passed) => {
      for (const route of active) {
        const id = route.truckId
        const driven = shownKm(id, route.id)
        // On a city-wide map only the general direction matters, not every bend
        const { point, heading } = poseAt(route, driven, 0.04 + 0.35 * shownSpeed(id, route.id))
        headings[id] = id in headings ? turnTowards(headings[id], heading, 1 - Math.exp(-passed / TURN_MS)) : heading
        let marker = truckMarkers.current[id]
        if (!marker) {
          const node = element('button', 'truck-marker', truckHtml(TRUCKS[id]), () => navigate(`/ride/${TRUCKS[id].letter}`))
          node.setAttribute('aria-label', `Ride along with ${TRUCKS[id].name}`)
          node.title = 'Ride along'
          marker = new Marker({ element: node, subpixelPositioning: true }).setLngLat(point).addTo(map)
          truckMarkers.current[id] = marker
        }
        marker.setLngLat(point)
        marker.getElement().firstElementChild.style.transform = `rotate(${headings[id]}deg)`
        if (redrawLines) map.getSource(`ahead-${id}`).setData(line(lineAhead(route, driven)))
      }
    }
    draw(true, 0)
    let wait = 0
    return onFrame(passed => {
      wait -= passed
      const redraw = wait <= 0
      if (redraw) wait = REDRAW_LINE_MS
      draw(redraw, passed)
    })
  }, [map, routes])

  // Card beside the selected bin
  const bin = bins.find(b => b.id === selected)
  if (!card.current) card.current = document.createElement('div')
  useEffect(() => {
    if (!map || !bin) return undefined
    const at = [bin.longitude, bin.latitude]
    const marker = new Marker({ element: card.current, anchor: 'left', offset: [20, 0] }).setLngLat(at).addTo(map)
    card.current.style.zIndex = 5
    if (!map.getBounds().contains(at)) map.flyTo({ center: at, zoom: 14 })
    return () => marker.remove()
  }, [map, selected, Boolean(bin)])

  const show = bounds => map?.fitBounds(bounds, { padding: 24 })
  return (
    <div className="city-map">
      <div ref={container} className="fill" />
      {error && <p className="map-error">The map background could not load. Check your internet connection.</p>}
      <div className="areas" role="group" aria-label="Go to">
        <button onClick={() => show(CITY)}>City</button>
        <button onClick={() => show(CAMPUS)}>University campus</button>
      </div>
      {bin && createPortal(<BinCard bin={bin} />, card.current)}
    </div>
  )
}
