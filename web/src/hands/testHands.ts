import type { HandFrame } from './types'

type Point = { x: number; y: number; z: number }

function point(x: number, y: number): Point {
  return { x, y, z: 0 }
}

export function pinchMidpoint(frame: HandFrame): { x: number; y: number } {
  const thumb = frame.landmarks[4]
  const index = frame.landmarks[8]
  return {
    x: (thumb.x + index.x) / 2,
    y: (thumb.y + index.y) / 2,
  }
}

/**
 * Build a 21-point hand in the screen plane.
 * `openness` is tip distance divided by hand size: 0 is closed, 1 is open.
 */
export function makeHand(options: {
  timestampMs: number
  openness: number
  center?: { x: number; y: number }
  scale?: number
  hand?: HandFrame['hand']
}): HandFrame {
  const center = options.center ?? { x: 0.5, y: 0.5 }
  const scale = options.scale ?? 0.2
  const halfGap = (options.openness * scale) / 2

  const landmarks: Point[] = Array.from({ length: 21 }, () =>
    point(center.x, center.y),
  )

  landmarks[0] = point(center.x, center.y + scale)
  landmarks[4] = point(center.x - halfGap, center.y)
  landmarks[8] = point(center.x + halfGap, center.y)
  landmarks[9] = point(center.x, center.y)

  return {
    hand: options.hand ?? 'right',
    landmarks,
    timestampMs: options.timestampMs,
  }
}
