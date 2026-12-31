import { QuadraticBezierLine } from '@react-three/drei'
import { curveBehind, edgePoint } from '../graph/layout'
import { folderEdges } from '../graph/connections'
import { visibleFiles } from '../graph/visibility'
import { useSceneStore } from '../store'
import type { Vec3 } from '../graph/types'

function Curve({
  from,
  to,
  fromRadius,
  toRadius,
  dashed,
}: {
  from: Vec3
  to: Vec3
  fromRadius: number
  toRadius: number
  dashed: boolean
}) {
  const start = edgePoint(from, to, fromRadius)
  const end = edgePoint(to, from, toRadius)
  const mid = curveBehind(start, end)
  return (
    <QuadraticBezierLine
      start={start}
      end={end}
      mid={mid}
      color="#8fd4ea"
      lineWidth={1.15}
      transparent
      opacity={0.62}
      dashed={dashed}
      raycast={() => null}
    />
  )
}

export function ImportLines() {
  const files = useSceneStore((state) => state.files)
  const edges = useSceneStore((state) => state.edges)
  const showSupport = useSceneStore((state) => state.showSupport)
  const selectedFolderId = useSceneStore((state) => state.selectedFolderId)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const folderPoses = useSceneStore((state) => state.folderPoses)
  const filePositions = useSceneStore((state) => state.filePositions)

  if (!selectedFolderId) return null
  if (openedFileId) return null

  if (openedFolderId) {
    const openFiles = new Set(
      visibleFiles(files, showSupport, openedFolderId).map((file) => file.id),
    )
    return (
      <>
        {edges.map((edge) => {
          if (!openFiles.has(edge.from) && !openFiles.has(edge.to)) return null
          const from =
            filePositions[edge.from] ?? folderPoses[selectedFolderId]?.position
          const to =
            filePositions[edge.to] ??
            folderPoses[files.find((file) => file.id === edge.to)?.parentId ?? '']
              ?.position
          if (!from || !to) return null
          return (
            <Curve
              key={`${edge.from}->${edge.to}`}
              from={from}
              to={to}
              fromRadius={0.38}
              toRadius={filePositions[edge.to] ? 0.38 : 0.7}
              dashed={edge.confidence === 'guess'}
            />
          )
        })}
      </>
    )
  }

  return (
    <>
      {folderEdges(files, edges)
        .filter(
          (edge) =>
            edge.from === selectedFolderId || edge.to === selectedFolderId,
        )
        .map((edge) => {
          const from = folderPoses[edge.from]?.position
          const to = folderPoses[edge.to]?.position
          if (!from || !to) return null
          return (
            <Curve
              key={`${edge.from}->${edge.to}`}
              from={from}
              to={to}
              fromRadius={0.72 * (folderPoses[edge.from]?.scale ?? 1)}
              toRadius={0.72 * (folderPoses[edge.to]?.scale ?? 1)}
              dashed={edge.confidence === 'guess'}
            />
          )
        })}
    </>
  )
}
