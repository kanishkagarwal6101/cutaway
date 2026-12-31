import type { GraphNode } from '../graph/types'
import type { NodeTraffic, Speed } from './types'

const SPEED_RANK: Record<Speed, number> = {
  unknown: 0,
  ok: 1,
  slow: 2,
  very_slow: 3,
}

export function fileIdFromNode(nodeId: string): string {
  return nodeId.split('::')[0] ?? nodeId
}

export function pieceIdForNode(
  nodeId: string,
  files: GraphNode[],
  openedFolderId: string | null,
  openedFileId: string | null,
): string | null {
  const fileId = fileIdFromNode(nodeId)
  const file = files.find((item) => item.id === fileId)
  if (!file) return null
  if (openedFileId && fileId === openedFileId) return nodeId
  if (openedFolderId && file.parentId === openedFolderId) return fileId
  return file.parentId
}

export function worseTraffic(
  current: NodeTraffic | undefined,
  next: NodeTraffic,
): NodeTraffic {
  if (!current) return next
  if (next.status === 'error' && current.status !== 'error') return next
  if (SPEED_RANK[next.speed] > SPEED_RANK[current.speed]) return next
  return current
}

export function rollupTraffic(
  nodeTraffic: Record<string, NodeTraffic>,
  files: GraphNode[],
  openedFolderId: string | null,
  openedFileId: string | null,
): Record<string, NodeTraffic> {
  const rolled: Record<string, NodeTraffic> = {}
  for (const [nodeId, traffic] of Object.entries(nodeTraffic)) {
    const pieceId = pieceIdForNode(
      nodeId,
      files,
      openedFolderId,
      openedFileId,
    )
    if (!pieceId) continue
    rolled[pieceId] = worseTraffic(rolled[pieceId], traffic)
  }
  return rolled
}

export function visiblePath(
  path: string[],
  files: GraphNode[],
  openedFolderId: string | null,
  openedFileId: string | null,
): string[] {
  const hops: string[] = []
  for (const nodeId of path) {
    const pieceId = pieceIdForNode(
      nodeId,
      files,
      openedFolderId,
      openedFileId,
    )
    if (!pieceId) continue
    if (hops[hops.length - 1] !== pieceId) hops.push(pieceId)
  }
  return hops
}

export function trafficColor(traffic: NodeTraffic | undefined): string | null {
  if (!traffic || traffic.speed === 'unknown') return null
  if (traffic.status === 'error' || traffic.speed === 'very_slow') return '#e25b5b'
  if (traffic.speed === 'slow') return '#e0b15a'
  return '#3dcc8a'
}

export function timingLabel(traffic: NodeTraffic | undefined): string {
  if (!traffic) return 'No requests yet.'
  if (traffic.samples < 20 || traffic.p95Ms === null) {
    return `Not enough data (${traffic.samples}/20 samples). Last self time ${traffic.selfMs.toFixed(1)} ms.`
  }
  const speed =
    traffic.speed === 'ok'
      ? 'normal'
      : traffic.speed === 'slow'
        ? 'slower than usual'
        : 'much slower than usual'
  return `${speed}. Self time ${traffic.selfMs.toFixed(1)} ms, p95 ${traffic.p95Ms.toFixed(1)} ms.`
}
