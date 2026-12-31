import type { Object3D } from 'three'

export function pieceFromObject(
  object: Object3D | null,
): { id: string; kind: 'folder' | 'file' | 'function' | 'class' } | null {
  let current = object
  while (current) {
    const id = current.userData.pieceId
    const kind = current.userData.pieceKind
    if (
      typeof id === 'string' &&
      (kind === 'folder' || kind === 'file' || kind === 'function' || kind === 'class')
    ) {
      return { id, kind }
    }
    current = current.parent
  }
  return null
}

export function fileIdFromObject(object: Object3D | null): string | null {
  const piece = pieceFromObject(object)
  return piece?.kind === 'file' ? piece.id : null
}
