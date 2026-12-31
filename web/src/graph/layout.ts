import { sortFoldersByPipeline } from './pipeline'
import type { GraphNode, Vec3 } from './types'

export type FolderPose = {
  position: Vec3
  scale: number
  dim: number
  facing: number
}

export function fileSize(linesOfCode: number, maxLines: number): number {
  const t = Math.sqrt(Math.max(linesOfCode, 1) / Math.max(maxLines, 1))
  return 0.42 + t * 0.7
}

export function folderSize(linesOfCode: number, maxLines: number): number {
  const t = Math.sqrt(Math.max(linesOfCode, 1) / Math.max(maxLines, 1))
  return 0.92 + t * 0.58
}

export function wrapDelta(delta: number, count: number): number {
  if (count <= 0) return 0
  let wrapped = delta
  const half = count / 2
  while (wrapped > half) wrapped -= count
  while (wrapped < -half) wrapped += count
  return wrapped
}

export function carouselRadius(count: number): number {
  return Math.max(5.6, count * 0.42)
}

export function carouselLayout(
  folders: GraphNode[],
  offset: number,
  focus: Vec3,
  options: { pushedBack?: boolean; openFolderId?: string | null } = {},
): Record<string, FolderPose> {
  const ordered = sortFoldersByPipeline(folders)
  const count = ordered.length
  const poses: Record<string, FolderPose> = {}
  if (count === 0) return poses

  const radius = carouselRadius(count)
  const push = options.pushedBack ? 5.2 : 0

  ordered.forEach((folder, index) => {
    const delta = wrapDelta(index - offset, count)
    const angle = delta * ((Math.PI * 2) / count)
    const facing = Math.max(0, Math.cos(angle))
    const steps = Math.abs(delta)
    const near = Math.max(0, 1 - steps / 4.4)
    const falloff = near * (0.35 + facing * 0.65)
    const opened = options.openFolderId === folder.id
    const tucked = Boolean(options.pushedBack) && !opened
    const scale = opened ? 1 : (0.3 + falloff * 0.7) * (tucked ? 0.62 : 1)
    poses[folder.id] = {
      position: [
        focus[0] + Math.sin(angle) * radius,
        focus[1],
        focus[2] + (Math.cos(angle) - 1) * radius - (tucked ? push : 0),
      ],
      scale,
      dim: opened ? 1 : tucked ? 0.14 + falloff * 0.2 : 0.16 + falloff * 0.84,
      facing,
    }
  })

  return poses
}

type ArcOrder = 'name' | 'line'

const MAX_PER_ROW: Record<ArcOrder, number> = { name: 5, line: 4 }
const ROW_GAP = 2.2

function arcRows(count: number, order: ArcOrder) {
  const rows = Math.max(1, Math.ceil(count / MAX_PER_ROW[order]))
  const perRow = Math.max(1, Math.ceil(count / rows))
  const spacing =
    order === 'line'
      ? Math.max(1.85, Math.min(2.55, 16 / perRow))
      : Math.max(1.15, Math.min(2.3, 14 / perRow))
  return { rows, perRow, spacing }
}

export function fileArcLayout(
  files: GraphNode[],
  origin: Vec3,
  order: ArcOrder = 'name',
): Record<string, Vec3> {
  const ordered = files.slice().sort((a, b) =>
    order === 'line'
      ? a.startLine - b.startLine || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name),
  )
  const positions: Record<string, Vec3> = {}
  const { rows, perRow, spacing } = arcRows(ordered.length, order)
  const rise = rows > 1 ? 0.35 : order === 'line' ? 0.85 : 1.35

  ordered.forEach((file, index) => {
    const row = Math.floor(index / perRow)
    const rowCount = Math.min(perRow, ordered.length - row * perRow)
    const column = index - row * perRow
    const t = rowCount === 1 ? 0.5 : column / (rowCount - 1)
    const nx = (t - 0.5) * 2
    positions[file.id] = [
      origin[0] + (t - 0.5) * (rowCount - 1) * spacing,
      origin[1] + (1 - nx * nx) * rise - 0.15 + ((rows - 1) / 2 - row) * ROW_GAP,
      origin[2] + 0.2,
    ]
  })

  return positions
}

export const CAMERA_FOV = 42
const HALF_FOV_TAN = Math.tan((CAMERA_FOV * Math.PI) / 360)

/** Camera distance that shows the whole ring, including its sides, up close. */
export function fitCarousel(count: number, aspect: number): number {
  const radius = carouselRadius(count)
  return Math.max(10.5, (radius + 0.6) / (HALF_FOV_TAN * aspect) - radius)
}

/** Camera distance that fits an opened folder or file, whichever way is tighter. */
export function fitOpened(count: number, order: ArcOrder, aspect: number): number {
  const { rows, perRow, spacing } = arcRows(count, order)
  // An opened folder's halves slide about 3.8 units either side of the centre.
  const halfWidth = Math.max(3.8, ((perRow - 1) * spacing) / 2 + 0.9)
  const halfHeight = ((rows - 1) * ROW_GAP) / 2 + 2
  return Math.max(halfWidth / (HALF_FOV_TAN * aspect), halfHeight / HALF_FOV_TAN) * 1.05
}

export function edgePoint(from: Vec3, to: Vec3, radius: number): Vec3 {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const length = Math.hypot(dx, dy, dz) || 1
  const inset = Math.min(radius, length * 0.45)
  return [
    from[0] + (dx / length) * inset,
    from[1] + (dy / length) * inset,
    from[2] + (dz / length) * inset,
  ]
}

export function curveBehind(from: Vec3, to: Vec3): Vec3 {
  return [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2 - 0.35,
    Math.min(from[2], to[2]) - 2.6,
  ]
}
