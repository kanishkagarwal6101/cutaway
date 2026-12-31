type Point = { x: number; y: number }
type AxisFilter = { raw: number; smoothed: number; speed: number }

export type PointMemory = {
  x: AxisFilter
  y: AxisFilter
  time: number
}

const MIN_CUTOFF = 1.0
const BETA = 0.7
const D_CUTOFF = 1.0

function alphaFor(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dt)
}

function filterAxis(
  prev: AxisFilter | undefined,
  raw: number,
  dt: number,
): AxisFilter {
  if (!prev) return { raw, smoothed: raw, speed: 0 }

  const rawSpeed = (raw - prev.raw) / dt
  const speedAlpha = alphaFor(D_CUTOFF, dt)
  const speed = speedAlpha * rawSpeed + (1 - speedAlpha) * prev.speed
  const alpha = alphaFor(MIN_CUTOFF + BETA * Math.abs(speed), dt)
  const smoothed = alpha * raw + (1 - alpha) * prev.smoothed
  return { raw, smoothed, speed }
}

export function smoothPoint(
  previous: PointMemory | null,
  raw: Point,
  now: number,
): { point: Point; memory: PointMemory } {
  const elapsed = previous ? (now - previous.time) / 1000 : 0
  const dt = elapsed > 0 ? elapsed : 1 / 60
  const x = filterAxis(previous?.x, raw.x, dt)
  const y = filterAxis(previous?.y, raw.y, dt)
  return {
    point: { x: x.smoothed, y: y.smoothed },
    memory: { x, y, time: now },
  }
}
