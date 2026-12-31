import { describe, expect, it } from 'vitest'
import { blastGlow, visibleBlast } from './blast'
import type { GraphNode } from './types'

const files: GraphNode[] = [
  {
    id: 'app/models.py',
    kind: 'file',
    name: 'models.py',
    parentId: 'app',
    path: 'app/models.py',
    startLine: 1,
    endLine: 10,
    linesOfCode: 10,
  },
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
    id: 'app/api_read.py',
    kind: 'file',
    name: 'api_read.py',
    parentId: 'app',
    path: 'app/api_read.py',
    startLine: 1,
    endLine: 10,
    linesOfCode: 10,
  },
]

describe('visible blast radius', () => {
  it('rolls dependent files up to folders until that folder is open', () => {
    expect(
      visibleBlast({ 'app/main.py': 1, 'app/api_read.py': 2 }, files, null, null),
    ).toEqual({ app: 1 })
  })

  it('keeps file ids when the folder is open, and closer distance wins', () => {
    expect(
      visibleBlast({ 'app/main.py': 2, 'app/api_read.py': 1 }, files, 'app', null),
    ).toEqual({ 'app/main.py': 2, 'app/api_read.py': 1 })
  })

  it('makes closer dependents brighter', () => {
    expect(blastGlow(1)).toBeGreaterThan(blastGlow(2))
    expect(blastGlow(2)).toBeGreaterThan(blastGlow(4))
    expect(blastGlow(1)).toBeLessThan(0.7)
    expect(blastGlow(undefined)).toBe(0)
  })
})
