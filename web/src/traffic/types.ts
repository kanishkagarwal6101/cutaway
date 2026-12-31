export type Speed = 'unknown' | 'ok' | 'slow' | 'very_slow'

export type NodeTraffic = {
  speed: Speed
  samples: number
  p95Ms: number | null
  heatMs: number
  selfMs: number
  status: 'ok' | 'error'
}

export type SpanEvent = {
  traceId: string
  spanId: string
  parentSpanId: string | null
  nodeId: string | null
  name: string
  startMs: number
  durationMs: number
  selfMs: number
  heatMs?: number
  status: 'ok' | 'error'
}

export type LiveTrace = {
  traceId: string
  status: 'ok' | 'error'
  path: string[]
  nodes: Record<string, NodeTraffic>
  spans: SpanEvent[]
}

export type Flight = {
  id: string
  path: string[]
  status: 'ok' | 'error'
  startedAt: number
}
