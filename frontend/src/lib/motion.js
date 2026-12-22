import { useEffect, useState } from 'react'

// Truck positions change many times a second, far too often to go through React.
// They live here, and one animation loop moves them for every map and progress bar.
//
// Reports arrive unevenly, so trucks are drawn slightly in the past: there are then
// always two reports to glide between, and a truck never has to guess or jump.

const SETTLE_MS = 90
const PAUSE_MS = 700 // a longer gap means the truck stood still, not that reports are slow
const trucks = new Map() // truck id -> { routeId, reports, gap, shown, speed }
const listeners = new Set()
let frame = null
let last = 0

export function reportKm(truckId, routeId, km) {
  const now = performance.now()
  const truck = trucks.get(truckId)
  if (truck?.routeId !== routeId) {
    trucks.set(truckId, { routeId, reports: [{ at: now, km }], gap: 100, shown: km, speed: 0 })
    return
  }
  const latest = truck.reports.at(-1)
  const gap = now - latest.at
  if (gap < PAUSE_MS) truck.gap += (gap - truck.gap) * 0.1
  truck.reports.push({ at: now, km: Math.max(latest.km, km) })
  if (truck.reports.length > 80) truck.reports.shift()
}

export const forgetTrucks = () => trucks.clear()

const current = (truckId, routeId) => {
  const truck = trucks.get(truckId)
  return truck?.routeId === routeId ? truck : null
}

/** Km the truck has driven on this route, or 0 if nothing was reported yet. */
export const shownKm = (truckId, routeId) => current(truckId, routeId)?.shown ?? 0

/** How fast the truck moves on screen, in km per real second. */
export const shownSpeed = (truckId, routeId) => current(truckId, routeId)?.speed ?? 0

/** Km at a moment, on a straight line between the two reports around it. */
export function kmAt(reports, moment) {
  const after = reports.findIndex(r => r.at > moment)
  if (after === 0) return reports[0].km
  if (after < 0) return reports.at(-1).km
  const [a, b] = [reports[after - 1], reports[after]]
  return a.km + (b.km - a.km) * (moment - a.at) / (b.at - a.at)
}

function tick(now) {
  const passed = Math.min(Math.max(now - last, 0), 1000)
  last = now
  for (const truck of trucks.values()) {
    const moment = now - Math.max(120, truck.gap * 2)
    while (truck.reports.length > 2 && truck.reports[1].at < moment) truck.reports.shift()
    const before = truck.shown
    truck.shown += (kmAt(truck.reports, moment) - truck.shown) * (1 - Math.exp(-passed / SETTLE_MS))
    if (passed) truck.speed += ((truck.shown - before) / passed * 1000 - truck.speed) * (1 - Math.exp(-passed / 400))
  }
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
