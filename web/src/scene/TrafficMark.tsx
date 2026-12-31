import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BoxGeometry, EdgesGeometry, type LineBasicMaterial, type Mesh } from 'three'
import type { NodeTraffic } from '../traffic/types'

export function TrafficMark({
  size,
  traffic,
}: {
  size: [number, number, number]
  traffic: NodeTraffic | undefined
}) {
  const pulse = useRef<Mesh>(null)
  const outline = useRef<LineBasicMaterial>(null)
  const edges = useMemo(
    () => new EdgesGeometry(new BoxGeometry(size[0] * 1.08, size[1] * 1.08, size[2] * 1.08)),
    [size],
  )
  const slow = traffic?.speed === 'slow' || traffic?.speed === 'very_slow'
  const error = traffic?.status === 'error'

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (pulse.current) {
      const scale = slow ? 1 + Math.sin(t * 6) * 0.045 : 1
      pulse.current.scale.setScalar(scale)
      pulse.current.visible = Boolean(slow)
    }
    if (outline.current) {
      outline.current.opacity = error ? 0.35 + (Math.sin(t * 10) * 0.5 + 0.5) * 0.65 : 0
    }
  })

  if (!traffic) return null

  return (
    <group userData={{ traffic: true }}>
      <mesh ref={pulse} raycast={() => null} visible={Boolean(slow)} userData={{ traffic: true }}>
        <boxGeometry args={size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges} raycast={() => null} userData={{ traffic: true }}>
        <lineBasicMaterial
          ref={outline}
          color="#ffd0d0"
          transparent
          opacity={0}
          toneMapped={false}
        />
      </lineSegments>
    </group>
  )
}
