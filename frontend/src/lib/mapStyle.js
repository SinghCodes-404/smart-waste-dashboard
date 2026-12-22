// Both maps use OpenFreeMap: free, no API key, credit line required.
const TILES = 'https://tiles.openfreemap.org/styles'

export const YARD = [76.7385, 30.7553]
export const CITY = [[76.715, 30.692], [76.822, 30.774]]
export const CAMPUS = [[76.568, 30.764], [76.586, 30.777]]

async function loadStyle(name, repaint) {
  const response = await fetch(`${TILES}/${name}`)
  if (!response.ok) throw new Error('The map could not be loaded')
  const style = await response.json()
  return { ...style, layers: style.layers.map(repaint).filter(Boolean) }
}

const paint = (layer, changes) => ({ ...layer, paint: { ...layer.paint, ...changes } })

/** Light map with some life in it: green parks, blue water. */
export const dayStyle = () => loadStyle('positron', layer => {
  const { id, type } = layer
  if (type === 'background') return paint(layer, { 'background-color': '#f3f3ef' })
  if (type === 'fill' && /water/.test(id)) return paint(layer, { 'fill-color': '#b7d7e8' })
  if (type === 'line' && /water/.test(id)) return paint(layer, { 'line-color': '#b7d7e8' })
  if (type === 'fill' && /park|wood|grass/.test(id)) return paint(layer, { 'fill-color': '#cfe5c6', 'fill-opacity': 0.8 })
  if (type === 'fill' && /residential/.test(id)) return paint(layer, { 'fill-color': '#ecebe4' })
  if (type === 'fill' && /building/.test(id)) return paint(layer, { 'fill-color': '#e0ded5' })
  return layer
})

/** Dark green-grey map with 3D buildings, for riding along. */
export const nightStyle = ({ labels = true } = {}) => loadStyle('liberty', layer => {
  const { id, type } = layer
  const water = /water/.test(id)
  switch (type) {
    case 'background': return { ...layer, paint: { 'background-color': '#24302e' } }
    case 'raster': return null
    case 'fill': {
      const color = water ? '#1d3a4a'
        : /park|wood|grass|pitch|cemetery/.test(id) ? '#27443a'
        : /building/.test(id) ? '#34423f' : '#283532'
      return { ...layer, paint: { 'fill-color': color } }
    }
    case 'line': {
      const color = water ? '#1d3a4a'
        : /casing|boundary|rail/.test(id) ? '#1c2624'
        : /motorway|trunk|primary|secondary/.test(id) ? '#6d7c78' : '#4b5956'
      return paint(layer, { 'line-color': color })
    }
    case 'fill-extrusion': return paint(layer, { 'fill-extrusion-color': '#475652', 'fill-extrusion-opacity': 0.9 })
    case 'symbol':
      if (!labels || /poi|shield|oneway|airport|highway|road|water/.test(id)) return null
      return paint(layer, { 'text-color': '#dfe6e2', 'text-halo-color': '#1c2624' })
    default: return layer
  }
})

export const line = coordinates => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })
export const collection = features => ({ type: 'FeatureCollection', features })
