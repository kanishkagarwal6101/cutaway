export type HandName = 'left' | 'right'

export type HandFrame = {
  hand: HandName
  landmarks: { x: number; y: number; z: number }[]
  timestampMs: number
}

export type PinchState = {
  isPinching: boolean
  position: { x: number; y: number }
  justStarted: boolean
  justEnded: boolean
}

export type TrackingStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'denied'
  | 'missing'
  | 'error'
