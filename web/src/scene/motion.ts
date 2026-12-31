import { useEffect, useState } from 'react'

export function springStep(
  current: number,
  target: number,
  velocity: number,
  delta: number,
  duration = 0.5,
) {
  const omega = 7.2 / duration
  const nextVelocity =
    velocity + (-2 * omega * velocity - omega * omega * (current - target)) * delta
  const next = current + nextVelocity * delta
  return { value: next, velocity: nextVelocity }
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window === 'undefined'
      ? false
      : window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return reduced
}
