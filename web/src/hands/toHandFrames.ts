import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import type { HandFrame, HandName } from './types'

function handName(categoryName: string | undefined): HandName {
  return categoryName === 'Left' ? 'left' : 'right'
}

export function toHandFrames(
  result: HandLandmarkerResult,
  timestampMs: number,
): HandFrame[] {
  return result.landmarks.map((landmarks, index) => ({
    hand: handName(result.handedness[index]?.[0]?.categoryName),
    // Mirror x so moving a hand to the right moves it right on screen.
    landmarks: landmarks.map((point) => ({
      x: 1 - point.x,
      y: point.y,
      z: point.z,
    })),
    timestampMs,
  }))
}
