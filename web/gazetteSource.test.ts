import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { gazetteRootFromGraph, resolveGazetteFile } from './gazetteSource'

const graphPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'public/graph.json')
const root = gazetteRootFromGraph(graphPath)

describe('resolveGazetteFile', () => {
  it('finds a Gazette Python file', () => {
    const file = resolveGazetteFile(root, 'app/collectors/common.py')
    expect(file).toBe(path.resolve(root, 'app/collectors/common.py'))
  })

  it('rejects parent-directory paths', () => {
    expect(resolveGazetteFile(root, '../Gazette/app/collectors/common.py')).toBeNull()
    expect(resolveGazetteFile(root, 'app/../../etc/passwd')).toBeNull()
  })

  it('rejects absolute paths and non-Python files', () => {
    expect(resolveGazetteFile(root, '/etc/passwd')).toBeNull()
    expect(resolveGazetteFile(root, 'app/collectors')).toBeNull()
  })
})
