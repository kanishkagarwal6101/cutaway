import type { HandFrame, PinchState } from './types'

export const initialPinchState: PinchState = {
  isPinching: false,
  position: { x: 0, y: 0 },
  justStarted: false,
  justEnded: false,
}

const START_THRESHOLD = 0.35
const END_THRESHOLD = 0.55
const LOST_HAND_HOLD_MS = 200

const MIN_CUTOFF = 1.0
const BETA = 1.0
const D_CUTOFF = 1.0

type Point = { x: number; y: number }
type AxisFilter = { raw: number; smoothed: number; speed: number }
type Memory = { x: AxisFilter; y: AxisFilter; time: number }

// Filter memory for each state we return, so PinchState needs no extra fields.
const memories = new WeakMap<PinchState, Memory>()

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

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

export function updatePinch(
  previous: PinchState,
  frame: HandFrame | null,
  now: number = frame?.timestampMs ?? performance.now(),
): PinchState {
  const memory = memories.get(previous)

  // Hand lost: hold an active pinch briefly, then drop it.
  if (!frame) {
    const hold =
      previous.isPinching &&
      memory !== undefined &&
      now - memory.time < LOST_HAND_HOLD_MS

    const next: PinchState = {
      isPinching: hold,
      position: previous.position,
      justStarted: false,
      justEnded: previous.isPinching && !hold,
    }
    if (hold) memories.set(next, memory)
    return next
  }

  const wrist = frame.landmarks[0]
  const thumb = frame.landmarks[4]
  const index = frame.landmarks[8]
  const knuckle = frame.landmarks[9]

  // Pinch strength, with hysteresis.
  const handSize = distance(wrist, knuckle)
  const openness = handSize > 0 ? distance(thumb, index) / handSize : Infinity
  const threshold = previous.isPinching ? END_THRESHOLD : START_THRESHOLD
  const isPinching = openness < threshold

  // Smoothed midpoint. The fallback avoids dividing by zero.
  const elapsed = memory ? (now - memory.time) / 1000 : 0
  const dt = elapsed > 0 ? elapsed : 1 / 60
  const x = filterAxis(memory?.x, (thumb.x + index.x) / 2, dt)
  const y = filterAxis(memory?.y, (thumb.y + index.y) / 2, dt)

  const next: PinchState = {
    isPinching,
    position: { x: x.smoothed, y: y.smoothed },
    justStarted: isPinching && !previous.isPinching,
    justEnded: !isPinching && previous.isPinching,
  }
  memories.set(next, { x, y, time: now })
  return next
}