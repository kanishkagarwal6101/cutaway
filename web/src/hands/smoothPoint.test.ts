import { describe, expect, it } from 'vitest'
import { smoothPoint } from './smoothPoint'

describe('smoothPoint', () => {
  it('starts on the first sample', () => {
    const next = smoothPoint(null, { x: 0.4, y: 0.6 }, 0)
    expect(next.point).toEqual({ x: 0.4, y: 0.6 })
  })

  it('lags a sudden jump instead of snapping to it', () => {
    const first = smoothPoint(null, { x: 0.2, y: 0.2 }, 0)
    const second = smoothPoint(first.memory, { x: 0.8, y: 0.2 }, 16)
    expect(second.point.x).toBeGreaterThan(0.2)
    expect(second.point.x).toBeLessThan(0.8)
  })
})
