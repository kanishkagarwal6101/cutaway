import type { Vec3 } from './types'

export const LAYOUT_STORAGE_KEY = 'cutaway.fileOffsets.v1'

export type FileOffsets = Record<string, Vec3>

type StorageLike = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function isVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part))
  )
}

export function offsetFromOrigin(position: Vec3, origin: Vec3): Vec3 {
  return [
    position[0] - origin[0],
    position[1] - origin[1],
    position[2] - origin[2],
  ]
}

export function positionFromOffset(offset: Vec3, origin: Vec3): Vec3 {
  return [
    origin[0] + offset[0],
    origin[1] + offset[1],
    origin[2] + offset[2],
  ]
}

export function placeSavedFiles(
  defaults: Record<string, Vec3>,
  offsets: FileOffsets,
  origin: Vec3,
): Record<string, Vec3> {
  const positions: Record<string, Vec3> = { ...defaults }
  for (const id of Object.keys(defaults)) {
    const offset = offsets[id]
    if (offset) positions[id] = positionFromOffset(offset, origin)
  }
  return positions
}

export function readSavedOffsets(
  storage: StorageLike | null = typeof localStorage === 'undefined'
    ? null
    : localStorage,
): FileOffsets {
  if (!storage) return {}
  try {
    const raw = storage.getItem(LAYOUT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const offsets: FileOffsets = {}
    for (const [id, value] of Object.entries(parsed)) {
      if (isVec3(value)) offsets[id] = value
    }
    return offsets
  } catch {
    return {}
  }
}

export function writeSavedOffsets(
  offsets: FileOffsets,
  storage: StorageLike | null = typeof localStorage === 'undefined'
    ? null
    : localStorage,
) {
  if (!storage) return
  try {
    storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(offsets))
  } catch {
    // Ignore quota or private-mode failures. The live scene still works.
  }
}
