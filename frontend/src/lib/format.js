export const TRUCKS = {
  'TRUCK-A': { letter: 'A', name: 'Truck A', kind: 'Dry waste', color: '#1c7c54', bright: '#2fb37c' },
  'TRUCK-B': { letter: 'B', name: 'Truck B', kind: 'E-waste', color: '#c8501e', bright: '#f07a3c' },
  'TRUCK-C': { letter: 'C', name: 'Truck C', kind: 'Mixed waste', color: '#2d5fb3', bright: '#5b93ee' },
}

export const FULL_PCT = 80

export function fillColor(pct) {
  if (pct >= FULL_PCT) return '#d0342c'
  if (pct >= 55) return '#d99a1c'
  return '#7f9c8d'
}

const SHORTER = {
  'Sector 26 Grain Mkt': 'Sector 26 Grain Market',
  'Sector 7 Residential': 'Sector 7',
  'Industrial Area Ph-1': 'Industrial Area 1',
  'Industrial Area Ph-2': 'Industrial Area 2',
  'PGI Hospital Road': 'PGI Hospital',
}
export const placeName = bin => (bin ? SHORTER[bin.name] ?? bin.name : 'Yard')

export const pct = value => `${Math.round(value)}%`
export const km = value => `${value.toFixed(1)} km`
export const kg = value => (value >= 1000 ? `${(value / 1000).toFixed(1)} t` : `${Math.round(value)} kg`)

/** The API sends UTC times without a timezone. */
export const clock = iso => new Date(`${iso}Z`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

export function duration(hours) {
  const minutes = Math.round(hours * 60)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export const STREAMS = [
  { key: 'dry_waste_kg', name: 'Dry waste', where: 'Recycling', color: '#1c7c54' },
  { key: 'ewaste_kg', name: 'E-waste', where: 'E-waste recycler', color: '#c8501e' },
  { key: 'landfill_kg', name: 'Everything else', where: 'Landfill', color: '#6b7671' },
]

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
