import { expect, it } from 'vitest'
import { kmAt } from './motion'

it('glides between reports and holds still outside them', () => {
  const reports = [{ at: 0, km: 1 }, { at: 100, km: 2 }, { at: 150, km: 4 }]
  expect([-10, 0, 50, 100, 125, 150, 900].map(t => kmAt(reports, t))).toEqual([1, 1, 1.5, 2, 3, 4, 4])
})
