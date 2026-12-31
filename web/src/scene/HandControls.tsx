import { useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import {
  indexTip,
  pinchDistance,
  shouldOpenFromSpread,
  zoomFromSpread,
} from '../hands/gestures'
import { smoothPoint, type PointMemory } from '../hands/smoothPoint'
import { initialPinchState, updatePinch } from '../hands/updatePinch'
import type { HandFrame, PinchState } from '../hands/types'
import { useSceneStore } from '../store'
import { pieceFromObject } from './fileId'

type HandControlsProps = {
  handsRef: RefObject<HandFrame[]>
}

type PieceHit = {
  id: string
  kind: 'folder' | 'file' | 'function' | 'class'
}

type TwoHandMode =
  | {
      kind: 'open'
      id: string
      pieceKind: PieceHit['kind']
      startDistance: number
      opened: boolean
    }
  | {
      kind: 'zoom'
      startDistance: number
      startCameraDistance: number
    }

const HOVER_HOLD_MS = 90

const raycaster = new Raycaster()
const pointer = new Vector2()
const hitPoint = new Vector3()
const dragPlane = new Plane()
const cameraDirection = new Vector3()

function setPointerFromNormalized(x: number, y: number) {
  pointer.x = x * 2 - 1
  pointer.y = -(y * 2 - 1)
}

export function HandControls({ handsRef }: HandControlsProps) {
  const { camera, scene, gl } = useThree()
  const pinchRef = useRef<Record<'left' | 'right', PinchState>>({
    left: initialPinchState,
    right: initialPinchState,
  })
  const pinchGrabRef = useRef<{ hand: 'left' | 'right'; id: string } | null>(null)
  const rotateRef = useRef<{
    hand: 'left' | 'right'
    x: number
    offset: number
  } | null>(null)
  const twoHandRef = useRef<TwoHandMode | null>(null)
  const pinchStampRef = useRef<Record<'left' | 'right', number>>({
    left: 0,
    right: 0,
  })
  const pointMemoryRef = useRef<Record<'left' | 'right', PointMemory | null>>({
    left: null,
    right: null,
  })
  const pointStampRef = useRef<Record<'left' | 'right', number>>({
    left: 0,
    right: 0,
  })
  const pointRef = useRef<Record<'left' | 'right', { x: number; y: number } | null>>(
    {
      left: null,
      right: null,
    },
  )
  const hoverHoldRef = useRef<{ id: string; until: number } | null>(null)

  const pickAt = (x: number, y: number): PieceHit | null => {
    setPointerFromNormalized(x, y)
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects(scene.children, true)
    for (const hit of hits) {
      const piece = pieceFromObject(hit.object)
      if (piece) return piece
    }
    return null
  }

  const moveGrabbedToPointer = (x: number, y: number) => {
    const id = useSceneStore.getState().grabbedId
    const position = id ? useSceneStore.getState().filePositions[id] : null
    if (!id || !position) return

    setPointerFromNormalized(x, y)
    raycaster.setFromCamera(pointer, camera)
    camera.getWorldDirection(cameraDirection)
    dragPlane.setFromNormalAndCoplanarPoint(
      cameraDirection,
      new Vector3(...position),
    )
    if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
      useSceneStore.getState().moveFile(id, [hitPoint.x, hitPoint.y, hitPoint.z])
    }
  }

  const openPiece = (pieceKind: PieceHit['kind'], id: string) => {
    const state = useSceneStore.getState()
    if (pieceKind === 'folder') {
      if (state.openedFolderId === id) state.closeFolder()
      else state.openFolder(id)
      return
    }
    if (pieceKind === 'file') state.openFile(id)
  }

  useFrame(() => {
    const hands = handsRef.current ?? []
    const byHand = {
      left: hands.find((hand) => hand.hand === 'left') ?? null,
      right: hands.find((hand) => hand.hand === 'right') ?? null,
    }

    const now = performance.now()
    for (const hand of ['left', 'right'] as const) {
      const frame = byHand[hand]
      if (frame && frame.timestampMs === pinchStampRef.current[hand]) continue
      pinchRef.current[hand] = updatePinch(
        pinchRef.current[hand],
        frame,
        frame?.timestampMs ?? now,
      )
      pinchStampRef.current[hand] = frame?.timestampMs ?? 0
    }

    const left = pinchRef.current.left
    const right = pinchRef.current.right
    const bothPinching = left.isPinching && right.isPinching

    if (bothPinching) {
      rotateRef.current = null
      if (pinchGrabRef.current) {
        pinchGrabRef.current = null
        useSceneStore.getState().setGrabbed(null)
        useSceneStore.getState().setHandGrabbing(false)
      }

      const distance = pinchDistance(left.position, right.position)
      if (!twoHandRef.current) {
        const leftHit = pickAt(left.position.x, left.position.y)
        const rightHit = pickAt(right.position.x, right.position.y)
        if (leftHit && rightHit && leftHit.id === rightHit.id) {
          twoHandRef.current = {
            kind: 'open',
            id: leftHit.id,
            pieceKind: leftHit.kind,
            startDistance: distance,
            opened: false,
          }
        } else if (!leftHit && !rightHit) {
          twoHandRef.current = {
            kind: 'zoom',
            startDistance: distance,
            startCameraDistance: useSceneStore.getState().cameraDistance,
          }
        }
      }

      const twoHand = twoHandRef.current
      if (twoHand?.kind === 'open' && !twoHand.opened) {
        if (shouldOpenFromSpread(twoHand.startDistance, distance)) {
          openPiece(twoHand.pieceKind, twoHand.id)
          twoHand.opened = true
        }
      }
      if (twoHand?.kind === 'zoom') {
        useSceneStore
          .getState()
          .setCameraDistance(
            zoomFromSpread(
              twoHand.startDistance,
              distance,
              twoHand.startCameraDistance,
            ),
          )
      }
      return
    }

    twoHandRef.current = null

    if (hands.length > 0 && !left.isPinching && !right.isPinching) {
      let pointed: PieceHit | null = null
      for (const hand of ['right', 'left'] as const) {
        const frame = byHand[hand]
        const tip = frame ? indexTip(frame.landmarks) : null
        if (!tip || !frame) {
          pointMemoryRef.current[hand] = null
          pointRef.current[hand] = null
          pointStampRef.current[hand] = 0
          continue
        }
        if (frame.timestampMs !== pointStampRef.current[hand]) {
          const smoothed = smoothPoint(
            pointMemoryRef.current[hand],
            tip,
            frame.timestampMs,
          )
          pointMemoryRef.current[hand] = smoothed.memory
          pointRef.current[hand] = smoothed.point
          pointStampRef.current[hand] = frame.timestampMs
        }
        const point = pointRef.current[hand]
        if (!point) continue
        pointed = pickAt(point.x, point.y)
        if (pointed) break
      }
      if (pointed) {
        hoverHoldRef.current = { id: pointed.id, until: now + HOVER_HOLD_MS }
        useSceneStore.getState().setHovered(pointed.id)
      } else if (hoverHoldRef.current && now < hoverHoldRef.current.until) {
        useSceneStore.getState().setHovered(hoverHoldRef.current.id)
      } else {
        hoverHoldRef.current = null
        useSceneStore.getState().setHovered(null)
      }
    } else if (hands.length === 0) {
      pointMemoryRef.current.left = null
      pointMemoryRef.current.right = null
      pointRef.current.left = null
      pointRef.current.right = null
      hoverHoldRef.current = null
    }

    for (const hand of ['left', 'right'] as const) {
      const next = pinchRef.current[hand]

      if (next.justStarted) {
        const piece = pickAt(next.position.x, next.position.y)
        if (piece?.kind === 'file') {
          pinchGrabRef.current = { hand, id: piece.id }
          useSceneStore.getState().setGrabbed(piece.id)
          useSceneStore.getState().setHandGrabbing(true)
        } else if (piece?.kind === 'folder') {
          useSceneStore.getState().selectFolder(piece.id)
        } else if (piece?.kind === 'function' || piece?.kind === 'class') {
          useSceneStore.getState().setHovered(piece.id)
        } else {
          rotateRef.current = {
            hand,
            x: next.position.x,
            offset: useSceneStore.getState().carouselOffset,
          }
        }
      }

      if (
        next.isPinching &&
        pinchGrabRef.current?.hand === hand &&
        pinchGrabRef.current.id
      ) {
        moveGrabbedToPointer(next.position.x, next.position.y)
      }

      if (next.isPinching && rotateRef.current?.hand === hand) {
        const canvas = gl.domElement
        const dx = (next.position.x - rotateRef.current.x) * canvas.clientWidth
        if (Math.abs(dx) >= 3) {
          const count = Math.max(
            Object.keys(useSceneStore.getState().folderPoses).length,
            1,
          )
          useSceneStore.getState().setSpinning(true)
          useSceneStore
            .getState()
            .setCarouselOffset(
              rotateRef.current.offset - dx / Math.max(count * 18, 80),
            )
        }
      }

      if (next.justEnded && pinchGrabRef.current?.hand === hand) {
        pinchGrabRef.current = null
        useSceneStore.getState().setGrabbed(null)
        useSceneStore.getState().setHandGrabbing(false)
      }

      if (next.justEnded && rotateRef.current?.hand === hand) {
        const spun = useSceneStore.getState().spinning
        rotateRef.current = null
        if (spun) useSceneStore.getState().snapCarousel()
      }
    }
  })

  return null
}
