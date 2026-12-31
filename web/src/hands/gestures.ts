export const CAMERA_DISTANCE_MIN = 10
export const CAMERA_DISTANCE_MAX = 28
export const CAMERA_DISTANCE_DEFAULT = 18.5
export const OPEN_SPREAD = 0.08

export function clampCameraDistance(distance: number): number {
  return Math.min(CAMERA_DISTANCE_MAX, Math.max(CAMERA_DISTANCE_MIN, distance))
}

export function pinchDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function shouldOpenFromSpread(
  startDistance: number,
  currentDistance: number,
): boolean {
  return currentDistance - startDistance >= OPEN_SPREAD
}

export function zoomFromSpread(
  startPinchDistance: number,
  currentPinchDistance: number,
  startCameraDistance: number,
): number {
  if (startPinchDistance <= 0 || currentPinchDistance <= 0) {
    return clampCameraDistance(startCameraDistance)
  }
  return clampCameraDistance(
    startCameraDistance * (startPinchDistance / currentPinchDistance),
  )
}

export function indexTip(
  landmarks: { x: number; y: number }[],
): { x: number; y: number } | null {
  const tip = landmarks[8]
  return tip ? { x: tip.x, y: tip.y } : null
}
