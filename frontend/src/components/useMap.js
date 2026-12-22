import { useEffect, useRef, useState } from 'react'
import { Map } from 'maplibre-gl'

/** Creates a map once its style has loaded. `map` stays null until it can be drawn on. */
export function useMap(loadStyle, options) {
  const container = useRef(null)
  const [map, setMap] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let created
    let gone = false
    loadStyle().then(style => {
      if (gone) return
      created = new Map({ container: container.current, style, attributionControl: { compact: false }, ...options })
      created.on('load', () => { if (!gone) setMap(created) })
    }).catch(problem => { console.error(problem); if (!gone) setError(true) })
    return () => { gone = true; setMap(null); created?.remove() }
  }, []) // the map is made once; later changes go through its own methods

  return { container, map, error }
}

export const firstLabel = map => map.getStyle().layers.find(layer => layer.type === 'symbol')?.id

export function setData(map, source, data) {
  const existing = map.getSource(source)
  if (existing) existing.setData(data)
  else map.addSource(source, { type: 'geojson', data })
  return !existing
}
