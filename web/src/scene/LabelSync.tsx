import { useFrame, useThree } from '@react-three/fiber'
import type { RefObject } from 'react'
import { Vector3 } from 'three'
import { useSceneStore } from '../store'

type LabelSyncProps = {
  overlayRef: RefObject<HTMLDivElement | null>
}

type PlacedLabel = {
  id: string
  text: string
  x: number
  y: number
  width: number
  height: number
  priority: number
}

const world = new Vector3()

function overlaps(a: PlacedLabel, b: PlacedLabel) {
  const pad = 6
  return !(
    a.x + a.width / 2 + pad < b.x - b.width / 2 ||
    a.x - a.width / 2 - pad > b.x + b.width / 2 ||
    a.y + a.height + pad < b.y ||
    a.y - pad > b.y + b.height
  )
}

export function LabelSync({ overlayRef }: LabelSyncProps) {
  const { camera, size, scene } = useThree()

  useFrame(() => {
    const overlay = overlayRef.current
    if (!overlay) return

    const openedFolderId = useSceneStore.getState().openedFolderId
    const openedFileId = useSceneStore.getState().openedFileId
    const pending: PlacedLabel[] = []
    scene.traverse((object) => {
      if (!object.userData.labelAnchor) return
      const id = String(object.userData.labelId ?? '')
      const text = String(object.userData.label ?? '')
      if (!id || !text) return
      const kind = object.parent?.userData.pieceKind
      const pieceId = String(object.parent?.userData.pieceId ?? '')
      if (openedFileId && kind === 'folder') return
      if (openedFolderId && kind === 'folder' && pieceId !== openedFolderId) return
      const scale = object.parent?.scale.x ?? 1
      if (scale < 0.5) return
      object.getWorldPosition(world)
      world.project(camera)
      if (world.z > 1) return
      pending.push({
        id,
        text,
        x: (world.x * 0.5 + 0.5) * size.width,
        y: (-world.y * 0.5 + 0.5) * size.height,
        width: Math.max(36, text.length * 8.4 + 14),
        height: 22,
        priority: 1 - world.z + scale,
      })
    })

    const seen = new Set<string>()
    for (const label of pending) {
      seen.add(label.id)
      let node = overlay.querySelector<HTMLDivElement>(
        `[data-label-id="${CSS.escape(label.id)}"]`,
      )
      if (!node) {
        node = document.createElement('div')
        node.className = 'piece-label'
        node.dataset.labelId = label.id
        overlay.appendChild(node)
      }
      node.textContent = label.text
      node.style.display = 'block'
      node.style.transform = `translate(${label.x}px, ${label.y}px) translate(-50%, 0)`
      const rect = node.getBoundingClientRect()
      const overlayRect = overlay.getBoundingClientRect()
      label.width = rect.width
      label.height = rect.height
      label.x = rect.left - overlayRect.left + rect.width / 2
      label.y = rect.top - overlayRect.top
    }

    pending.sort((a, b) => b.priority - a.priority)
    const placed: PlacedLabel[] = []
    const visible = new Map<string, PlacedLabel>()
    for (const label of pending) {
      let candidate = { ...label }
      let guard = 0
      while (placed.some((other) => overlaps(candidate, other)) && guard < 3) {
        candidate = { ...candidate, y: candidate.y + candidate.height + 6 }
        guard += 1
      }
      if (placed.some((other) => overlaps(candidate, other))) continue
      placed.push(candidate)
      visible.set(candidate.id, candidate)
    }

    for (const child of [...overlay.children]) {
      const node = child as HTMLDivElement
      const id = node.dataset.labelId
      if (!id) continue
      if (!seen.has(id)) {
        node.remove()
        continue
      }
      const placedLabel = visible.get(id)
      if (!placedLabel) {
        node.style.display = 'none'
        continue
      }
      node.style.display = 'block'
      node.style.transform = `translate(${placedLabel.x}px, ${placedLabel.y}px) translate(-50%, 0)`
    }
  })

  return null
}
