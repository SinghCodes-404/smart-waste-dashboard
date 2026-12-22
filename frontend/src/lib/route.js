// A truck's place is one number: how many km of its route it has driven.
// Everything drawn on screen is worked out from that number.

const EPSILON_KM = 0.001

/** Turns the API's legs into one line with the km reached at every point. */
export function buildRoute(route) {
  const points = []
  const kms = []
  const stops = []
  let legStart = 0

  for (const leg of route.legs) {
    const path = leg.path.map(([lat, lng]) => [lng, lat])
    const lengths = path.slice(1).map((p, i) => distance(path[i], p))
    const total = lengths.reduce((a, b) => a + b, 0) || 1
    let along = 0
    path.forEach((point, i) => {
      if (i) along += lengths[i - 1]
      points.push(point)
      kms.push(legStart + leg.km * (along / total))
    })
    legStart += leg.km
    stops.push({ id: leg.to, km: legStart })
  }
  return { id: route.id, truckId: route.truck_id, minutes: route.estimated_time_min, points, kms, stops, km: legStart }
}

/** Length in degrees of latitude. Fine for comparing pieces of the same short leg. */
function distance([lng1, lat1], [lng2, lat2]) {
  return Math.hypot(lat2 - lat1, (lng2 - lng1) * Math.cos(lat1 * Math.PI / 180))
}

/** Position after driving `km`, and the index of the next point. */
export function placeAt(route, km) {
  const { points, kms } = route
  const at = Math.min(Math.max(km, 0), route.km)
  let low = 1
  let high = points.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (kms[middle] > at) high = middle
    else low = middle + 1
  }
  const span = kms[low] - kms[low - 1]
  const t = span > 0 ? Math.min((at - kms[low - 1]) / span, 1) : 1
  const [a, b] = [points[low - 1], points[low]]
  return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], next: low }
}

/**
 * Position and heading, evened out over `spread` km of road on both sides.
 * Without this a truck twitches at every small bend the map data has, most of
 * all in roundabouts. Never looks past a stop, where trucks may turn around.
 */
export function poseAt(route, km, spread) {
  const at = Math.min(Math.max(km, 0), route.km)
  const leg = Math.max(route.stops.findIndex(stop => at <= stop.km), 0)
  const start = leg ? route.stops[leg - 1].km : 0
  const end = route.stops[leg].km

  const reach = Math.min(spread, at - start, end - at)
  const around = [-1, -0.5, 0, 0.5, 1].map(share => placeAt(route, at + share * reach).point)
  const point = [0, 1].map(axis => around.reduce((sum, p) => sum + p[axis], 0) / around.length)

  const from = placeAt(route, Math.max(at - spread, start)).point
  const to = placeAt(route, Math.min(at + spread, end - EPSILON_KM / 100)).point
  return { point, heading: compass(from, to) }
}

function compass([lng1, lat1], [lng2, lat2]) {
  return (Math.atan2((lng2 - lng1) * Math.cos(lat1 * Math.PI / 180), lat2 - lat1) * 180 / Math.PI + 360) % 360
}

/** The part of the route still to be driven. */
export function lineAhead(route, km) {
  const { point, next } = placeAt(route, km)
  return [point, ...route.points.slice(next)]
}

/** How many stops are behind the truck. The final stop is the yard. */
export function stopsDone(route, km) {
  return route.stops.filter(stop => stop.km <= km + EPSILON_KM).length
}

/** Progress from 0 to 1 when every leg is drawn equally long. */
export function evenProgress(route, km) {
  const done = stopsDone(route, km)
  if (done >= route.stops.length) return 1
  const from = done ? route.stops[done - 1].km : 0
  return (done + Math.max(0, km - from) / (route.stops[done].km - from)) / route.stops.length
}

/** Moves an angle part of the way to another, the short way round. */
export function turnTowards(from, to, share) {
  const difference = ((to - from + 540) % 360) - 180
  return (from + difference * share + 360) % 360
}
