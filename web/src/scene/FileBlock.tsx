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

type FileBlockProps = {
  file: GraphNode
  maxLines: number
  origin: Vec3
}

function lerp(current: number, target: number, alpha: number) {
  return current + (target - current) * alpha
}

export function FileBlock({ file, maxLines, origin }: FileBlockProps) {
  const target = useSceneStore((state) => state.filePositions[file.id])
  const errors = useSceneStore((state) => state.errors)
  const hoveredId = useSceneStore((state) => state.hoveredId)
  const grabbedId = useSceneStore((state) => state.grabbedId)
  const setHovered = useSceneStore((state) => state.setHovered)
  const setGrabbed = useSceneStore((state) => state.setGrabbed)
  const openFile = useSceneStore((state) => state.openFile)
  const group = useRef<Group>(null)
  const size = fileSize(file.linesOfCode, maxLines)
  const active = hoveredId === file.id || grabbedId === file.id
  const traffic = usePieceTraffic(file.id)
  const color =
    trafficColor(traffic) ??
    pieceColor({
      error: pathHasError(errors, file.path),
      active,
    })
  const slow = traffic?.speed === 'slow' || traffic?.speed === 'very_slow'
  const blastDistance = useBlastDistance(file.id)
  const agentLook = useAgentLook(file.id)
  const glow = agentLook ? 0.72 : blastGlow(blastDistance)

  useFrame((state, delta) => {
    if (!group.current || !target) return
    if (grabbedId === file.id) {
      group.current.position.set(target[0], target[1], target[2])
    } else {
      const alpha = 1 - Math.exp(-delta * 7)
      group.current.position.x = lerp(group.current.position.x, target[0], alpha)
      group.current.position.y = lerp(group.current.position.y, target[1], alpha)
      group.current.position.z = lerp(group.current.position.z, target[2], alpha)
    }
    const pulse = slow ? 1 + Math.sin(state.clock.elapsedTime * 6) * 0.045 : 1
    group.current.scale.setScalar(pulse)
  })

  if (!target) return null

  return (
    <group
      ref={group}
      position={origin as Vec3}
      userData={{ pieceId: file.id, pieceKind: 'file', fileId: file.id }}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHovered(file.id)
      }}
      onPointerOut={() => {
        if (hoveredId === file.id) setHovered(null)
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
        setGrabbed(file.id)
      }}
      onDoubleClick={(event) => {
        event.stopPropagation()
        openFile(file.id)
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
      <PieceLabel
        id={file.id}
        text={file.name.replace(/\.py$/, '')}
        offset={size * 0.88}
      />
    </group>
  )
}
