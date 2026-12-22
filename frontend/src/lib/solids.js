// The bins on the ride-along map. Sizes are in metres and larger than life,
// otherwise a bin would be a few pixels wide.

const METRES_PER_DEGREE = 111320

/** A square block standing on the map. */
function block(center, size, base, top, color) {
  const east = size / 2 / (METRES_PER_DEGREE * Math.cos(center[1] * Math.PI / 180))
  const north = size / 2 / METRES_PER_DEGREE
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => [center[0] + x * east, center[1] + y * north])
  return { type: 'Feature', properties: { base, top, color }, geometry: { type: 'Polygon', coordinates: [ring] } }
}

const BIN_HEIGHT = 44

export function binSolids(center, fillPct, color) {
  const level = BIN_HEIGHT * Math.min(fillPct, 100) / 100
  return [
    block(center, 22, 0, level, color),
    block(center, 22, level, BIN_HEIGHT, '#dfe6e2'),
    block(center, 26, BIN_HEIGHT, BIN_HEIGHT + 4, '#10181a'),
  ]
}
