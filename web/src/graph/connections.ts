import type { GraphEdge, GraphNode } from './types'

export type FolderEdge = {
  from: string
  to: string
  confidence: GraphEdge['confidence']
}

export function folderEdges(
  files: GraphNode[],
  edges: GraphEdge[],
): FolderEdge[] {
  const parentByFile = new Map(files.map((file) => [file.id, file.parentId]))
  const seen = new Map<string, FolderEdge>()

  for (const edge of edges) {
    const from = parentByFile.get(edge.from)
    const to = parentByFile.get(edge.to)
    if (!from || !to || from === to) continue
    const key = `${from}->${to}`
    const current = seen.get(key)
    if (!current || (current.confidence === 'guess' && edge.confidence === 'certain')) {
      seen.set(key, { from, to, confidence: edge.confidence })
    }
  }

  return [...seen.values()]
}
