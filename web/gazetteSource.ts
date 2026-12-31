import fs from 'node:fs'
import path from 'node:path'

export function gazetteRootFromGraph(graphPath: string): string {
  const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8')) as { root?: string }
  return graph.root ?? ''
}

export function resolveGazetteFile(root: string, relPath: string): string | null {
  if (!root || !relPath) return null
  if (path.isAbsolute(relPath)) return null
  if (relPath.split(/[\\/]/).includes('..')) return null

  const resolvedRoot = path.resolve(root)
  const resolved = path.resolve(resolvedRoot, relPath)
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : resolvedRoot + path.sep
  if (resolved !== resolvedRoot && !resolved.startsWith(prefix)) return null
  if (!resolved.endsWith('.py')) return null
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null
  return resolved
}

export function readGazetteSource(root: string, relPath: string): string | null {
  const file = resolveGazetteFile(root, relPath)
  if (!file) return null
  return fs.readFileSync(file, 'utf8')
}
