import { describe, expect, it } from 'vitest'
import {
  LAYOUT_STORAGE_KEY,
  offsetFromOrigin,
  placeSavedFiles,
  readSavedOffsets,
  writeSavedOffsets,
} from './savedLayout'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value
    },
  }
}

describe('saved file layout', () => {
  it('keeps a dragged file at the same offset from the folder centre', () => {
    const defaults = {
      'app/collectors/common.py': [1, 2, 3] as [number, number, number],
      'app/collectors/rss.py': [4, 2, 3] as [number, number, number],
    }
    const offsets = {
      'app/collectors/common.py': offsetFromOrigin([2.5, 3, 3.2], [0, 1, 0]),
    }

    const placed = placeSavedFiles(defaults, offsets, [0, 1, 0])
    expect(placed['app/collectors/common.py']).toEqual([2.5, 3, 3.2])
    expect(placed['app/collectors/rss.py']).toEqual([4, 2, 3])
  })

  it('round-trips offsets through storage and ignores bad data', () => {
    const storage = memoryStorage()
    writeSavedOffsets(
      { 'app/collectors/common.py': [1.2, -0.4, 0.3] },
      storage,
    )
    expect(readSavedOffsets(storage)).toEqual({
      'app/collectors/common.py': [1.2, -0.4, 0.3],
    })

    const broken = memoryStorage({ [LAYOUT_STORAGE_KEY]: '{nope' })
    expect(readSavedOffsets(broken)).toEqual({})
  })
})
