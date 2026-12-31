import { describe, expect, it } from 'vitest'
import type { GraphNode } from '../graph/types'
import { pieceIdForNode, rollupTraffic, visiblePath } from './map'
import type { NodeTraffic } from './types'

const files: GraphNode[] = [
  {
    id: 'app/main.py',
    kind: 'file',
    name: 'main.py',
    parentId: 'app',
    path: 'app/main.py',
    startLine: 1,
    endLine: 10,
    linesOfCode: 10,
  },
  {
    id: 'app/synthesis/brief.py',
    kind: 'file',
    name: 'brief.py',
    parentId: 'app/synthesis',
    path: 'app/synthesis/brief.py',
    startLine: 1,
    endLine: 10,
    linesOfCode: 10,
  },
]

const slow: NodeTraffic = {
  speed: 'slow',
  samples: 20,
  p95Ms: 10,
  heatMs: 18,
  selfMs: 18,
  status: 'ok',
}

describe('traffic mapping', () => {
  it('maps a function onto its folder until that file is open', () => {
    expect(
      pieceIdForNode('app/main.py::ask', files, null, null),
    ).toBe('app')
    expect(
      pieceIdForNode('app/main.py::ask', files, 'app', null),
    ).toBe('app/main.py')
    expect(
      pieceIdForNode('app/main.py::ask', files, 'app', 'app/main.py'),
    ).toBe('app/main.py::ask')
  })

  it('collapses consecutive hops that land on the same visible block', () => {
    expect(
      visiblePath(
        ['app/main.py::ask', 'app/synthesis/brief.py::build_briefing'],
        files,
        null,
        null,
      ),
    ).toEqual(['app', 'app/synthesis'])
  })

  it('rolls the worst child speed up to the folder', () => {
    const rolled = rollupTraffic(
      { 'app/main.py::ask': slow },
      files,
      null,
      null,
    )
    expect(rolled.app?.speed).toBe('slow')
  })
})
