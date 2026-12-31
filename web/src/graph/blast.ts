import type { GraphNode } from './types'

export function pieceIdForDependent(
  nodeId: string,
  files: GraphNode[],
  openedFolderId: string | null,
  openedFileId: string | null,
): string | null {
  const fileId = nodeId.split('::')[0] ?? nodeId
  const file = files.find((item) => item.id === fileId)
  if (!file) return nodeId
  if (openedFileId && fileId === openedFileId) {
    return nodeId.includes('::') ? nodeId : fileId
  }
  if (openedFolderId && file.parentId === openedFolderId) return fileId
  return file.parentId
}

export function visibleBlast(
  dependents: Record<string, number>,
  files: GraphNode[],
  openedFolderId: string | null,
  openedFileId: string | null,
): Record<string, number> {
  const visible: Record<string, number> = {}
  for (const [nodeId, distance] of Object.entries(dependents)) {
    const pieceId = pieceIdForDependent(
      nodeId,
      files,
      openedFolderId,
      openedFileId,
    )
    if (!pieceId) continue
    const current = visible[pieceId]
    if (current === undefined || distance < current) {
      visible[pieceId] = distance
    }
  }
  return visible
}

export function blastGlow(distance: number | undefined): number {
  if (!distance) return 0
  return Math.max(0.16, 0.58 / distance)
}
