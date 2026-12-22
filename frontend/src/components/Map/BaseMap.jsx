import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@maplibre/maplibre-gl-leaflet'
import { MAP_CONFIG } from '../../utils/constants'

/** Background map from OpenFreeMap: free, no API key, credit line required. */
export default function BaseMap() {
  const map = useMap()

  useEffect(() => {
    const layer = L.maplibreGL({ style: MAP_CONFIG.styleUrl, attributionControl: false }).addTo(map)
    map.attributionControl.addAttribution(MAP_CONFIG.attribution)
    return () => {
      layer.remove()
      map.attributionControl?.removeAttribution(MAP_CONFIG.attribution)
    }
  }, [map])

  return null
}
