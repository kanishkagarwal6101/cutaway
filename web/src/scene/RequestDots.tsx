import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Mesh } from 'three'
import { useSceneStore } from '../store'
import { trafficColor, visiblePath } from '../traffic/map'
import { FLIGHT_MS, useTrafficStore } from '../traffic/store'
import type { Vec3 } from '../graph/types'

function hopPosition(
  pieceId: string,
  folderPoses: Record<string, { position: Vec3 }>,
  filePositions: Record<string, Vec3>,
): Vec3 | null {
  return filePositions[pieceId] ?? folderPoses[pieceId]?.position ?? null
}

function FlightDot({
  path,
  status,
  startedAt,
}: {
  path: string[]
  status: 'ok' | 'error'
  startedAt: number
}) {
  const mesh = useRef<Mesh>(null)
  const files = useSceneStore((state) => state.files)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const folderPoses = useSceneStore((state) => state.folderPoses)
  const filePositions = useSceneStore((state) => state.filePositions)
  const nodeTraffic = useTrafficStore((state) => state.nodeTraffic)
  const hops = useMemo(
    () => visiblePath(path, files, openedFolderId, openedFileId),
    [files, openedFileId, openedFolderId, path],
  )
  const lastNode = path[path.length - 1]
  const color =
    status === 'error'
      ? '#e25b5b'
      : trafficColor(lastNode ? nodeTraffic[lastNode] : undefined) ?? '#8fe7ff'

  useFrame(() => {
    if (!mesh.current || hops.length === 0) return
    const now = performance.now()
    const t = Math.min(1, Math.max(0, (now - startedAt) / FLIGHT_MS))
    const points = hops
      .map((hop) => hopPosition(hop, folderPoses, filePositions))
      .filter((point): point is Vec3 => Boolean(point))
    if (points.length === 0) {
      mesh.current.visible = false
      return
    }
    mesh.current.visible = true
    if (points.length === 1) {
      mesh.current.position.set(points[0][0], points[0][1] + 0.55, points[0][2])
      return
    }
    const scaled = t * (points.length - 1)
    const index = Math.min(points.length - 2, Math.floor(scaled))
    const local = scaled - index
    const from = points[index]
    const to = points[index + 1]
    mesh.current.position.set(
      from[0] + (to[0] - from[0]) * local,
      from[1] + (to[1] - from[1]) * local + 0.55,
      from[2] + (to[2] - from[2]) * local,
    )
  })

  if (hops.length === 0) return null

  return (
    <mesh ref={mesh} raycast={() => null}>
      <sphereGeometry args={[0.11, 12, 12]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={1.1}
        toneMapped={false}
      />
    </mesh>
  )
}

export function RequestDots() {
  const flights = useTrafficStore((state) => state.flights)
  const pruneFlights = useTrafficStore((state) => state.pruneFlights)

  useFrame(() => {
    pruneFlights(performance.now())
  })

  return (
    <>
      {flights.map((flight) => (
        <FlightDot
          key={flight.id}
          path={flight.path}
          status={flight.status}
          startedAt={flight.startedAt}
        />
      ))}
    </>
  )
}
