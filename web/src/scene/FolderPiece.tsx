import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BoxGeometry,
  EdgesGeometry,
  type Group,
  type Material,
  type MeshStandardMaterial,
} from 'three'
import { folderSize } from '../graph/layout'
import type { GraphNode } from '../graph/types'
import { folderLinesOfCode, visibleFiles } from '../graph/visibility'
import { useSceneStore } from '../store'
import { applyGlassFresnel, pathHasError, pieceColor } from './glass'
import { springStep, usePrefersReducedMotion } from './motion'
import { PieceLabel } from './PieceLabel'
import { TrafficMark } from './TrafficMark'
import { trafficColor } from '../traffic/map'
import { usePieceTraffic } from '../traffic/usePieceTraffic'
import { blastGlow } from '../graph/blast'
import { useAgentLook } from '../graph/useAgentLook'
import { useBlastDistance } from '../graph/useBlastDistance'

type FolderPieceProps = {
  folder: GraphNode
  maxLines: number
}

function lerp(current: number, target: number, alpha: number) {
  return current + (target - current) * alpha
}

function coreOffset(index: number, count: number, size: number) {
  const cols = Math.ceil(Math.sqrt(count))
  const row = Math.floor(index / cols)
  const col = index % cols
  const rows = Math.ceil(count / cols)
  const span = size * 0.42
  return [
    cols === 1 ? 0 : (col / (cols - 1) - 0.5) * span,
    rows === 1 ? 0 : (0.5 - row / (rows - 1)) * span * 0.7,
    ((index % 3) - 1) * size * 0.06,
  ] as const
}

export function FolderPiece({ folder, maxLines }: FolderPieceProps) {
  const files = useSceneStore((state) => state.files)
  const errors = useSceneStore((state) => state.errors)
  const showSupport = useSceneStore((state) => state.showSupport)
  const pose = useSceneStore((state) => state.folderPoses[folder.id])
  const selectedFolderId = useSceneStore((state) => state.selectedFolderId)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const hoveredId = useSceneStore((state) => state.hoveredId)
  const setHovered = useSceneStore((state) => state.setHovered)
  const selectFolder = useSceneStore((state) => state.selectFolder)
  const openFolder = useSceneStore((state) => state.openFolder)
  const closeFolder = useSceneStore((state) => state.closeFolder)
  const reducedMotion = usePrefersReducedMotion()
  const group = useRef<Group>(null)
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  const split = useRef(0)
  const splitVel = useRef(0)
  const fade = useRef(1)
  const fadeVel = useRef(0)

  const shownFiles = visibleFiles(files, showSupport, folder.id)
  const lines = folderLinesOfCode(files, folder.id, showSupport)
  const size = folderSize(lines, maxLines)
  const selected = selectedFolderId === folder.id
  const opened = openedFolderId === folder.id
  const hovered = hoveredId === folder.id
  const error = pathHasError(errors, folder.path)
  const traffic = usePieceTraffic(folder.id)
  const color =
    trafficColor(traffic) ??
    pieceColor({ error, active: selected || hovered })
  const slow = traffic?.speed === 'slow' || traffic?.speed === 'very_slow'
  const blastDistance = useBlastDistance(folder.id)
  const agentLook = useAgentLook(folder.id)
  const glow = agentLook ? 0.72 : blastGlow(blastDistance)
  const phase = useMemo(
    () => folder.id.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0),
    [folder.id],
  )

  useFrame((state, delta) => {
    if (!group.current || !pose) return
    const step = Math.min(delta, 0.033)
    const alpha = 1 - Math.exp(-step * 8)
    const bob = reducedMotion
      ? 0
      : Math.sin(state.clock.elapsedTime * 0.7 + phase) * 0.055
    group.current.position.x = lerp(group.current.position.x, pose.position[0], alpha)
    group.current.position.y = lerp(
      group.current.position.y,
      pose.position[1] + bob,
      alpha,
    )
    group.current.position.z = lerp(group.current.position.z, pose.position[2], alpha)
    const nextScale = lerp(group.current.scale.x, pose.scale, alpha)
    const pulse = slow ? 1 + Math.sin(state.clock.elapsedTime * 6) * 0.045 : 1
    group.current.scale.setScalar(nextScale * pulse)

    const splitNext = springStep(split.current, opened ? 1 : 0, splitVel.current, step)
    split.current = splitNext.value
    splitVel.current = splitNext.velocity
    const fadeNext = springStep(
      fade.current,
      opened ? 0.1 : Math.max(pose.dim, glow ? 0.42 + glow * 0.5 : 0),
      fadeVel.current,
      step,
    )
    fade.current = fadeNext.value
    fadeVel.current = fadeNext.velocity

    const half = size / 4
    const gap = split.current * (size * 1.7 + 0.85)
    if (left.current) left.current.position.x = -half - gap
    if (right.current) right.current.position.x = half + gap
    group.current.traverse((object) => {
      if (object.userData.hitBox || object.userData.traffic) return
      const material = (object as { material?: Material | Material[] }).material
      const materials = Array.isArray(material) ? material : material ? [material] : []
      for (const item of materials) {
        if ('opacity' in item) {
          const base = object.userData.core ? 1 : object.userData.glass ? 0.22 : 1
          item.opacity = fade.current * base
          item.transparent = true
        }
      }
    })
  })

  if (!pose) return null

  return (
    <group
      ref={group}
      position={pose.position}
      scale={pose.scale}
      userData={{ pieceId: folder.id, pieceKind: 'folder' }}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHovered(folder.id)
      }}
      onPointerOut={() => {
        if (hoveredId === folder.id) setHovered(null)
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
        selectFolder(folder.id)
      }}
      onDoubleClick={(event) => {
        event.stopPropagation()
        if (opened) closeFolder()
        else openFolder(folder.id)
      }}
    >
      {opened ? null : (
        <mesh userData={{ hitBox: true }}>
          <boxGeometry args={[size, size, size * 0.42]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      <group ref={left} position={[-size / 4, 0, 0]}>
        <GlassHalf
          size={size}
          color={color}
          opacity={pose.dim}
          glow={glow}
          look={agentLook}
        />
      </group>
      <group ref={right} position={[size / 4, 0, 0]}>
        <GlassHalf
          size={size}
          color={color}
          opacity={pose.dim}
          glow={glow}
          look={agentLook}
        />
      </group>
      {opened
        ? null
        : shownFiles.map((file, index) => {
            const offset = coreOffset(index, shownFiles.length, size)
            const coreError = pathHasError(errors, file.path)
            return (
              <mesh
                key={file.id}
                position={offset}
                userData={{ core: true }}
              >
                <sphereGeometry args={[Math.max(0.045, size * 0.055), 10, 10]} />
                <meshStandardMaterial
                  color={coreError ? '#e25b5b' : color}
                  emissive={coreError ? '#e25b5b' : glow ? '#8fe7ff' : color}
                  emissiveIntensity={coreError ? 0.85 : glow ? 0.55 + glow * 0.7 : 0.85}
                  transparent
                  opacity={pose.dim}
                />
              </mesh>
            )
          })}
      <TrafficMark
        size={[size, size, size * 0.42]}
        traffic={traffic}
      />
      <PieceLabel
        id={folder.id}
        text={folder.name}
        offset={opened ? size * 0.95 : size * 0.62}
      />
    </group>
  )
}

function GlassHalf({
  size,
  color,
  opacity,
  glow,
  look,
}: {
  size: number
  color: string
  opacity: number
  glow: number
  look: boolean
}) {
  const edges = useMemo(
    () => new EdgesGeometry(new BoxGeometry(size / 2, size, size * 0.42)),
    [size],
  )

  return (
    <group>
      <mesh userData={{ glass: true }}>
        <boxGeometry args={[size / 2, size, size * 0.42]} />
        <meshStandardMaterial
          color={color}
          emissive={look ? '#e0b15a' : glow ? '#8fe7ff' : '#000000'}
          emissiveIntensity={glow}
          transparent
          opacity={opacity * 0.22}
          roughness={0.12}
          metalness={0.08}
          depthWrite={false}
          ref={(material: MeshStandardMaterial | null) => {
            if (material) applyGlassFresnel(material, color)
          }}
        />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial
          color={look ? '#e0b15a' : glow ? '#8fe7ff' : color}
          transparent
          opacity={opacity}
          toneMapped={false}
        />
      </lineSegments>
    </group>
  )
}
