// Simple 3D shapes for the ride-along map. Sizes are in metres and larger than
// life, otherwise a truck would be a few pixels long.

const METRES_PER_DEGREE = 111320

/** A box lying on the map, turned to `heading`, `forward` metres ahead of the centre. */
function box(center, heading, { forward = 0, length, width, base, top, color }) {
  const angle = heading * Math.PI / 180
  const squash = Math.cos(center[1] * Math.PI / 180)
  const corner = (ahead, right) => [
    center[0] + (ahead * Math.sin(angle) + right * Math.cos(angle)) / (METRES_PER_DEGREE * squash),
    center[1] + (ahead * Math.cos(angle) - right * Math.sin(angle)) / METRES_PER_DEGREE,
  ]
  const [front, back, side] = [forward + length / 2, forward - length / 2, width / 2]
  const ring = [corner(front, -side), corner(front, side), corner(back, side), corner(back, -side), corner(front, -side)]
  return { type: 'Feature', properties: { base, top, color }, geometry: { type: 'Polygon', coordinates: [ring] } }
}

export function truckSolids(center, heading, color) {
  const part = shape => box(center, heading, shape)
  return [
    part({ length: 60, width: 20, base: 0, top: 4, color: '#10181a' }),
    part({ forward: -9, length: 42, width: 23, base: 4, top: 25, color }),
    part({ forward: -9, length: 36, width: 17, base: 25, top: 26.5, color: '#eef1ec' }),
    part({ forward: 21, length: 15, width: 21, base: 4, top: 12, color: '#f7f4e6' }),
    part({ forward: 20.5, length: 14, width: 20, base: 12, top: 18, color: '#2a3a40' }),
    part({ forward: 19, length: 12, width: 21, base: 18, top: 20, color: '#f7f4e6' }),
  ]
}

const BIN_HEIGHT = 44

export function binSolids(center, fillPct, color) {
  const level = BIN_HEIGHT * Math.min(fillPct, 100) / 100
  return [
    box(center, 35, { length: 22, width: 22, base: 0, top: level, color }),
    box(center, 35, { length: 22, width: 22, base: level, top: BIN_HEIGHT, color: '#dfe6e2' }),
    box(center, 35, { length: 26, width: 26, base: BIN_HEIGHT, top: BIN_HEIGHT + 4, color: '#10181a' }),
  ]
}
