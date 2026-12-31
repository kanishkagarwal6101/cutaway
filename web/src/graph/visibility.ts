import type { GraphNode } from './types'

const HIDDEN_FOLDERS = new Set(['tests', 'scripts'])
const HIDDEN_FILES = new Set(['__init__.py', '__main__.py'])

export function isSupportFolder(folderId: string): boolean {
  return HIDDEN_FOLDERS.has(folderId)
}

export function isSupportFile(file: GraphNode): boolean {
  return HIDDEN_FILES.has(file.name)
}

export function visibleFolders(
  folders: GraphNode[],
  showSupport: boolean,
): GraphNode[] {
  return folders.filter((folder) => showSupport || !isSupportFolder(folder.id))
}

export function visibleFiles(
  files: GraphNode[],
  showSupport: boolean,
  folderId?: string,
): GraphNode[] {
  return files.filter((file) => {
    if (folderId && file.parentId !== folderId) return false
    if (!showSupport && isSupportFolder(file.parentId ?? '')) return false
    if (!showSupport && isSupportFile(file)) return false
    return true
  })
}

export function visibleSymbols(
  symbols: GraphNode[],
  fileId: string,
): GraphNode[] {
  return symbols
    .filter((symbol) => symbol.path === fileId)
    .slice()
    .sort((a, b) => a.startLine - b.startLine || a.name.localeCompare(b.name))
}

export function folderLinesOfCode(
  files: GraphNode[],
  folderId: string,
  showSupport: boolean,
): number {
  return visibleFiles(files, showSupport, folderId).reduce(
    (total, file) => total + file.linesOfCode,
    0,
  )
}
