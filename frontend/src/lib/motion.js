import { useEffect, useState } from 'react'

// Truck positions change many times a second, far too often to go through React.
// They live here, and one animation loop smooths them for every map and progress bar.

const SMOOTHING_MS = 200
const trucks = new Map() // truck id -> { routeId, target, shown }
const listeners = new Set()
let frame = null
let last = 0

export function reportKm(truckId, routeId, km) {
  const truck = trucks.get(truckId)
  if (truck?.routeId === routeId) truck.target = Math.max(truck.target, km)
  else trucks.set(truckId, { routeId, target: km, shown: km })
}

export const forgetTrucks = () => trucks.clear()

/** Km the truck has driven on this route, or 0 if nothing was reported yet. */
export function shownKm(truckId, routeId) {
  const truck = trucks.get(truckId)
  return truck?.routeId === routeId ? truck.shown : 0
}

function tick(now) {
  const passed = Math.min(now - last, 1000)
  last = now
  const share = 1 - Math.exp(-passed / SMOOTHING_MS)
  for (const truck of trucks.values()) truck.shown += (truck.target - truck.shown) * share
  for (const listener of listeners) listener(passed)
  frame = listeners.size ? requestAnimationFrame(tick) : null
}

/** Calls back on every animation frame with the milliseconds since the last one. */
export function onFrame(listener) {
  listeners.add(listener)
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  return () => listeners.delete(listener)
}

/** The truck's km for normal components, refreshed a few times a second. */
export function useTruckKm(route) {
  const read = () => (route ? shownKm(route.truckId, route.id) : 0)
  const [km, setKm] = useState(read)
  useEffect(() => {
    if (!route) return undefined
    let wait = 0
    return onFrame(passed => {
      wait -= passed
      if (wait > 0) return
      wait = 150
      setKm(read())
    })
  }, [route])
  return km
}
