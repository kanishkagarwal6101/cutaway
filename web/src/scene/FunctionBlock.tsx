import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { fileSize } from '../graph/layout'
import type { GraphNode, Vec3 } from '../graph/types'
import { useSceneStore } from '../store'
import { pathHasError, pieceColor } from './glass'
import { PieceLabel } from './PieceLabel'
import { TrafficMark } from './TrafficMark'
import { trafficColor } from '../traffic/map'
import { usePieceTraffic } from '../traffic/usePieceTraffic'
import { blastGlow } from '../graph/blast'
import { useAgentLook } from '../graph/useAgentLook'
import { useBlastDistance } from '../graph/useBlastDistance'

type FunctionBlockProps = {
  symbol: GraphNode
  maxLines: number
  origin: Vec3
}

function lerp(current: number, target: number, alpha: number) {
  return current + (target - current) * alpha
}

export function FunctionBlock({ symbol, maxLines, origin }: FunctionBlockProps) {
  const target = useSceneStore((state) => state.filePositions[symbol.id])
  const errors = useSceneStore((state) => state.errors)
  const hoveredId = useSceneStore((state) => state.hoveredId)
  const setHovered = useSceneStore((state) => state.setHovered)
  const group = useRef<Group>(null)
  const size = fileSize(symbol.linesOfCode, maxLines) * 0.72
  const active = hoveredId === symbol.id
  const traffic = usePieceTraffic(symbol.id)
  const color =
    trafficColor(traffic) ??
    pieceColor({
      error: pathHasError(errors, symbol.path),
      active,
    })
  const slow = traffic?.speed === 'slow' || traffic?.speed === 'very_slow'
  const blastDistance = useBlastDistance(symbol.id)
  const agentLook = useAgentLook(symbol.id)
  const glow = agentLook ? 0.72 : blastGlow(blastDistance)

  useFrame((state, delta) => {
    if (!group.current || !target) return
    const alpha = 1 - Math.exp(-delta * 7)
    group.current.position.x = lerp(group.current.position.x, target[0], alpha)
    group.current.position.y = lerp(group.current.position.y, target[1], alpha)
    group.current.position.z = lerp(group.current.position.z, target[2], alpha)
    const pulse = slow ? 1 + Math.sin(state.clock.elapsedTime * 6) * 0.045 : 1
    group.current.scale.setScalar(pulse)
  })

  if (!target) return null

  return (
    <group
      ref={group}
      position={origin as Vec3}
      userData={{ pieceId: symbol.id, pieceKind: symbol.kind }}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHovered(symbol.id)
      }}
      onPointerOut={() => {
        if (hoveredId === symbol.id) setHovered(null)
      }}
    >
      <mesh>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial
          color={color}
          emissive={agentLook ? '#e0b15a' : glow ? '#8fe7ff' : '#000000'}
          emissiveIntensity={glow}
          roughness={0.42}
          metalness={0.12}
        />
      </mesh>
      <TrafficMark size={[size, size, size]} traffic={traffic} />
      <PieceLabel id={symbol.id} text={symbol.name} offset={size * 1.25} />
    </group>
  )
}
