import { describe, expect, it } from 'vitest'
import { buildRoute, evenProgress, lineAhead, placeAt, stopsDone, turnTowards } from './route'

// Drives 4 km north with a middle point, then the same way back
const route = buildRoute({
  id: 1, truck_id: 'TRUCK-A', estimated_time_min: 18,
  legs: [
    { to: 'BIN-01', km: 4, path: [[0, 0], [1, 0], [4, 0]] },
    { to: 'YARD', km: 4, path: [[4, 0], [0, 0]] },
  ],
})

describe('route', () => {
  it('knows its length and stops', () => {
    expect(route.km).toBe(8)
    expect(route.stops).toEqual([{ id: 'BIN-01', km: 4 }, { id: 'YARD', km: 8 }])
  })

  it('places the truck along the road', () => {
    expect(placeAt(route, 0).point).toEqual([0, 0])
    expect(placeAt(route, 2).point[1]).toBeCloseTo(2)
    expect(placeAt(route, 6).point[1]).toBeCloseTo(2)
    expect(placeAt(route, 99).point).toEqual([0, 0])
  })

  it('points the truck the way it drives', () => {
    expect(placeAt(route, 2).heading).toBeCloseTo(0)
    expect(placeAt(route, 6).heading).toBeCloseTo(180)
  })

  it('leaves out the road already driven', () => {
    expect(lineAhead(route, 6)).toHaveLength(2)
    expect(lineAhead(route, 0).at(-1)).toEqual([0, 0])
  })

  it('counts a stop once the truck is there', () => {
    expect([0, 3.9, 4, 8].map(km => stopsDone(route, km))).toEqual([0, 0, 1, 2])
  })

  it('draws every leg equally long', () => {
    expect([0, 2, 4, 6, 8].map(km => evenProgress(route, km))).toEqual([0, 0.25, 0.5, 0.75, 1])
  })

  it('turns the short way round', () => {
    expect(turnTowards(350, 10, 0.5)).toBeCloseTo(0)
    expect(turnTowards(10, 350, 0.5)).toBeCloseTo(0)
  })
})
