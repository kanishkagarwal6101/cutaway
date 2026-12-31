import { describe, expect, it } from 'vitest'
import {
  CAMERA_DISTANCE_DEFAULT,
  CAMERA_DISTANCE_MAX,
  CAMERA_DISTANCE_MIN,
  clampCameraDistance,
  pinchDistance,
  shouldOpenFromSpread,
  zoomFromSpread,
} from './gestures'

describe('two-hand gestures', () => {
  it('opens only after the hands pull apart far enough', () => {
    expect(shouldOpenFromSpread(0.2, 0.24)).toBe(false)
    expect(shouldOpenFromSpread(0.2, 0.28)).toBe(true)
  })

  it('zooms in when the hands spread and out when they close', () => {
    const start = pinchDistance({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 })
    const spread = pinchDistance({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 })
    const closed = pinchDistance({ x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 })

    expect(zoomFromSpread(start, spread, CAMERA_DISTANCE_DEFAULT)).toBeLessThan(
      CAMERA_DISTANCE_DEFAULT,
    )
    expect(zoomFromSpread(start, closed, CAMERA_DISTANCE_DEFAULT)).toBeGreaterThan(
      CAMERA_DISTANCE_DEFAULT,
    )
  })

  it('keeps the camera inside the scroll zoom range', () => {
    expect(clampCameraDistance(4)).toBe(CAMERA_DISTANCE_MIN)
    expect(clampCameraDistance(40)).toBe(CAMERA_DISTANCE_MAX)
    expect(zoomFromSpread(0.2, 0.01, CAMERA_DISTANCE_DEFAULT)).toBe(
      CAMERA_DISTANCE_MAX,
    )
    expect(zoomFromSpread(0.2, 2, CAMERA_DISTANCE_DEFAULT)).toBe(
      CAMERA_DISTANCE_MIN,
    )
  })
})
