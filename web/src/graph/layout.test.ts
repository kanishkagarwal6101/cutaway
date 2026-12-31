import { describe, expect, it } from 'vitest'
import {
  carouselLayout,
  curveBehind,
  edgePoint,
  fileArcLayout,
  fileSize,
  fitCarousel,
  fitOpened,
  folderSize,
  wrapDelta,
} from './layout'
import { sortFoldersByPipeline } from './pipeline'
import type { GraphNode } from './types'
import { visibleFiles, visibleFolders } from './visibility'

function node(
  id: string,
  kind: GraphNode['kind'],
  parentId: string | null,
  name = id,
): GraphNode {
  return {
    id,
    kind,
    name,
    parentId,
    path: id,
    startLine: 1,
    endLine: 1,
    linesOfCode: 10,
  }
}

describe('folder carousel layout', () => {
  it('keeps pipeline order around the ring', () => {
    const folders = sortFoldersByPipeline([
      node('app/synthesis', 'folder', 'app', 'synthesis'),
      node('app/collectors', 'folder', 'app', 'collectors'),
      node('app/extraction', 'folder', 'app', 'extraction'),
    ])
    expect(folders.map((folder) => folder.id)).toEqual([
      'app/collectors',
      'app/extraction',
      'app/synthesis',
    ])
  })

  it('sorts a non-Gazette repo by folder path', () => {
    const folders = sortFoldersByPipeline([
      node('app/viz', 'folder', 'app', 'viz'),
      node('scripts', 'folder', null, 'scripts'),
      node('app', 'folder', null, 'app'),
      node('app/agent', 'folder', 'app', 'agent'),
    ])
    expect(folders.map((folder) => folder.id)).toEqual([
      'app',
      'app/agent',
      'app/viz',
      'scripts',
    ])
  })

  it('puts the focused folder at the centre and shrinks neighbours', () => {
    const folders = sortFoldersByPipeline([
      node('app/collectors', 'folder', 'app', 'collectors'),
      node('app/extraction', 'folder', 'app', 'extraction'),
      node('app/synthesis', 'folder', 'app', 'synthesis'),
    ])
    const poses = carouselLayout(folders, 0, [0, 1, 0])
    expect(poses['app/collectors'].position[0]).toBeCloseTo(0)
    expect(poses['app/collectors'].position[2]).toBeCloseTo(0)
    expect(poses['app/extraction'].scale).toBeLessThan(
      poses['app/collectors'].scale * 0.9,
    )
    expect(poses['app/extraction'].dim).toBeLessThan(poses['app/collectors'].dim)
    expect(poses['app/extraction'].position[2]).toBeLessThan(
      poses['app/collectors'].position[2],
    )
  })

  it('wraps carousel steps across the ends of the pipeline', () => {
    expect(wrapDelta(-1, 5)).toBe(-1)
    expect(wrapDelta(4, 5)).toBe(-1)
  })

  it('hides tests, scripts, and package files until asked', () => {
    const folders = [
      node('app/collectors', 'folder', 'app', 'collectors'),
      node('tests', 'folder', null, 'tests'),
      node('scripts', 'folder', null, 'scripts'),
    ]
    const files = [
      node('app/collectors/rss.py', 'file', 'app/collectors', 'rss.py'),
      node('app/collectors/__init__.py', 'file', 'app/collectors', '__init__.py'),
      node('app/collectors/__main__.py', 'file', 'app/collectors', '__main__.py'),
      node('tests/test_api.py', 'file', 'tests', 'test_api.py'),
    ]

    expect(visibleFolders(folders, false).map((folder) => folder.id)).toEqual([
      'app/collectors',
    ])
    expect(visibleFiles(files, false).map((file) => file.id)).toEqual([
      'app/collectors/rss.py',
    ])
    expect(visibleFolders(folders, true)).toHaveLength(3)
    expect(visibleFiles(files, true)).toHaveLength(4)
  })

  it('opens files onto an arc at the centre', () => {
    const positions = fileArcLayout(
      [
        node('app/collectors/rss.py', 'file', 'app/collectors', 'rss.py'),
        node('app/collectors/guardian.py', 'file', 'app/collectors', 'guardian.py'),
      ],
      [0, 1, 0],
    )

    expect(positions['app/collectors/guardian.py'][0]).toBeLessThan(
      positions['app/collectors/rss.py'][0],
    )
    expect(positions['app/collectors/rss.py'][1]).toBeGreaterThan(0.5)
    expect(positions['app/collectors/rss.py'][2]).toBeCloseTo(0.2)
  })

  it('wraps a long file into rows, in line order', () => {
    const symbols = Array.from({ length: 16 }, (_, index) => ({
      ...node(`m.py::f${index}`, 'function', 'm.py', `f${index}`),
      startLine: index + 1,
    }))
    const positions = fileArcLayout(symbols, [0, 0, 0], 'line')
    const all = Object.values(positions)

    expect(all).toHaveLength(16)
    expect(new Set(all.map(([x, y]) => `${x.toFixed(2)}:${y.toFixed(2)}`)).size).toBe(16)
    expect(Math.max(...all.map(([x]) => Math.abs(x)))).toBeLessThan(7)
    expect(positions['m.py::f0'][1]).toBeGreaterThan(positions['m.py::f15'][1])
  })

  it('moves the camera back for wider content and narrower stages', () => {
    expect(fitOpened(6, 'line', 1.3)).toBeGreaterThan(fitOpened(2, 'line', 1.3))
    expect(fitOpened(4, 'name', 0.8)).toBeGreaterThan(fitOpened(4, 'name', 1.6))
    expect(fitCarousel(15, 0.6)).toBeGreaterThan(fitCarousel(15, 1.4))
  })

  it('keeps the opened folder in front while the carousel recedes', () => {
    const folders = sortFoldersByPipeline([
      node('app/collectors', 'folder', 'app', 'collectors'),
      node('app/extraction', 'folder', 'app', 'extraction'),
      node('app/synthesis', 'folder', 'app', 'synthesis'),
    ])
    const poses = carouselLayout(folders, 0, [0, 1, 0], {
      pushedBack: true,
      openFolderId: 'app/collectors',
    })
    expect(poses['app/collectors'].position[2]).toBeCloseTo(0)
    expect(poses['app/collectors'].scale).toBeCloseTo(1)
    expect(poses['app/extraction'].position[2]).toBeLessThan(
      poses['app/collectors'].position[2],
    )
    expect(poses['app/extraction'].dim).toBeLessThan(0.4)
  })

  it('starts curves at block edges and bends them backward', () => {
    const start = edgePoint([0, 0, 0], [4, 0, 0], 1)
    const mid = curveBehind([0, 0, 0], [4, 0, 0])
    expect(start[0]).toBeCloseTo(1)
    expect(mid[2]).toBeLessThan(0)
  })

  it('makes larger files and folders bigger', () => {
    expect(fileSize(300, 300)).toBeGreaterThan(fileSize(10, 300))
    expect(folderSize(800, 800)).toBeGreaterThan(folderSize(20, 800))
  })
})
