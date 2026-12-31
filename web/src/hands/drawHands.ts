import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { HandFrame } from './types'

export function drawHands(
  context: CanvasRenderingContext2D,
  hands: HandFrame[],
  width: number,
  height: number,
) {
  context.clearRect(0, 0, width, height)
  context.lineWidth = 2
  context.lineCap = 'round'
  context.strokeStyle = '#7ad7ff'
  context.fillStyle = '#f4e4b3'

  for (const hand of hands) {
    for (const connection of HandLandmarker.HAND_CONNECTIONS) {
      const start = hand.landmarks[connection.start]
      const end = hand.landmarks[connection.end]
      if (!start || !end) continue
      context.beginPath()
      context.moveTo(start.x * width, start.y * height)
      context.lineTo(end.x * width, end.y * height)
      context.stroke()
    }

    for (const point of hand.landmarks) {
      context.beginPath()
      context.arc(point.x * width, point.y * height, 3.5, 0, Math.PI * 2)
      context.fill()
    }
  }
}
