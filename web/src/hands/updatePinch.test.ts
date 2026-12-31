import { describe, expect, it } from 'vitest'
import { initialPinchState, updatePinch } from './updatePinch'
import { makeHand, pinchMidpoint } from './testHands'
import type { PinchState } from './types'

function play(
  frames: Array<ReturnType<typeof makeHand> | null>,
  start: PinchState = initialPinchState,
): PinchState[] {
  const states: PinchState[] = []
  let previous = start
  for (const frame of frames) {
    previous = updatePinch(previous, frame)
    states.push(previous)
  }
  return states
}

function settlePinch(openness: number, center = { x: 0.5, y: 0.5 }) {
  const frames = Array.from({ length: 8 }, (_, index) =>
    makeHand({
      timestampMs: index * 16,
      openness,
      center,
    }),
  )
  return play(frames)
}

describe('updatePinch', () => {
  it('does not pinch an open hand', () => {
    const states = settlePinch(1)
    expect(states.at(-1)?.isPinching).toBe(false)
  })

  it('starts a pinch when the thumb and index finger close', () => {
    const open = settlePinch(1)
    const closed = updatePinch(
      open.at(-1) ?? initialPinchState,
      makeHand({ timestampMs: 200, openness: 0.1 }),
    )

    expect(closed.isPinching).toBe(true)
    expect(closed.justStarted).toBe(true)
    expect(closed.justEnded).toBe(false)
  })

  it('sets justStarted only on the first pinching frame', () => {
    const started = settlePinch(0.1)
    const held = updatePinch(
      started.at(-1) ?? initialPinchState,
      makeHand({ timestampMs: 200, openness: 0.1 }),
    )

    expect(started.some((state) => state.justStarted)).toBe(true)
    expect(held.isPinching).toBe(true)
    expect(held.justStarted).toBe(false)
  })

  it('ends a pinch only after the fingers open past a looser threshold', () => {
    let previous = initialPinchState
    let startedAt: number | null = null

    for (let step = 0; step <= 12; step += 1) {
      const openness = 1 - step * 0.075
      previous = updatePinch(
        previous,
        makeHand({ timestampMs: step * 16, openness }),
      )
      if (previous.justStarted) {
        startedAt = openness
        break
      }
    }

    expect(startedAt).not.toBeNull()
    expect(previous.isPinching).toBe(true)

    let endedAt: number | null = null
    for (let step = 1; step <= 12; step += 1) {
      const openness = (startedAt ?? 0.1) + step * 0.075
      previous = updatePinch(
        previous,
        makeHand({ timestampMs: 300 + step * 16, openness }),
      )
      if (previous.justEnded) {
        endedAt = openness
        break
      }
    }

    expect(endedAt).not.toBeNull()
    expect(previous.isPinching).toBe(false)
    expect(endedAt ?? 0).toBeGreaterThan(startedAt ?? 1)
  })

  it('uses hand size so the same pinch works close to and far from the camera', () => {
    const near = settlePinch(0.1, { x: 0.5, y: 0.5 })
    const farFrames = Array.from({ length: 8 }, (_, index) =>
      makeHand({
        timestampMs: index * 16,
        openness: 0.1,
        scale: 0.08,
      }),
    )
    const far = play(farFrames)

    expect(near.at(-1)?.isPinching).toBe(true)
    expect(far.at(-1)?.isPinching).toBe(true)
  })

  it('reports the pinch position near the midpoint of the two fingertips', () => {
    const center = { x: 0.35, y: 0.62 }
    const frames = Array.from({ length: 10 }, (_, index) =>
      makeHand({
        timestampMs: index * 16,
        openness: 0.1,
        center,
      }),
    )
    const lastFrame = frames.at(-1)
    const lastState = play(frames).at(-1)
    const expected = lastFrame ? pinchMidpoint(lastFrame) : center

    expect(lastState?.isPinching).toBe(true)
    expect(lastState?.position.x).toBeCloseTo(expected.x, 1)
    expect(lastState?.position.y).toBeCloseTo(expected.y, 1)
  })

  it('does not follow a one-frame landmark jump all the way', () => {
    const steady = Array.from({ length: 8 }, (_, index) =>
      makeHand({
        timestampMs: index * 16,
        openness: 0.1,
        center: { x: 0.4, y: 0.4 },
      }),
    )
    const beforeJump = play(steady).at(-1) ?? initialPinchState
    const jumped = updatePinch(
      beforeJump,
      makeHand({
        timestampMs: 160,
        openness: 0.1,
        center: { x: 0.8, y: 0.4 },
      }),
    )

    expect(jumped.isPinching).toBe(true)
    expect(jumped.position.x).toBeGreaterThan(beforeJump.position.x)
    expect(jumped.position.x).toBeLessThan(0.75)
  })
})
