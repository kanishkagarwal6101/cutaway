export type GraphNode = {
  id: string
  kind: 'folder' | 'file' | 'function' | 'class'
  name: string
  parentId: string | null
  path: string
  startLine: number
  endLine: number
  linesOfCode: number
}

export type GraphEdge = {
  from: string
  to: string
  kind: 'import' | 'call'
  confidence: 'certain' | 'guess'
}

export type CodeGraph = {
  root: string
  nodes: GraphNode[]
  edges: GraphEdge[]
  errors: { path: string; message: string }[]
}

export type Vec3 = [number, number, number]
