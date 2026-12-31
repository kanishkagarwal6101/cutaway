import { useLayoutEffect, useRef } from 'react'
import type { Group } from 'three'

type PieceLabelProps = {
  id: string
  text: string
  offset?: number
}

export function PieceLabel({ id, text, offset = 0.95 }: PieceLabelProps) {
  const group = useRef<Group>(null)

  useLayoutEffect(() => {
    const node = group.current
    if (!node) return
    node.userData.label = text
    node.userData.labelId = id
    node.userData.labelAnchor = true
  }, [id, text])

  return (
    <group
      ref={group}
      position={[0, -offset, 0]}
      userData={{ label: text, labelId: id, labelAnchor: true }}
    />
  )
}
