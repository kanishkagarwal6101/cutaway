import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Raycaster, Vector2 } from 'three'
import { useSceneStore } from '../store'
import { pieceFromObject } from './fileId'

const raycaster = new Raycaster()
const pointer = new Vector2()

function lerp(current: number, target: number, alpha: number) {
  return current + (target - current) * alpha
}

export function CarouselControls() {
  const { camera, scene, gl } = useThree()
  const drag = useRef<{ x: number; offset: number } | null>(null)

  useEffect(() => {
    const canvas = gl.domElement

    const hitsPiece = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      return raycaster
        .intersectObjects(scene.children, true)
        .some((hit) => pieceFromObject(hit.object))
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      if (useSceneStore.getState().grabbedId) return
      if (hitsPiece(event)) return
      drag.current = {
        x: event.clientX,
        offset: useSceneStore.getState().carouselOffset,
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!drag.current || useSceneStore.getState().grabbedId) return
      const dx = event.clientX - drag.current.x
      if (Math.abs(dx) < 3 && !useSceneStore.getState().spinning) return
      const count = Math.max(
        Object.keys(useSceneStore.getState().folderPoses).length,
        1,
      )
      useSceneStore.getState().setSpinning(true)
      useSceneStore
        .getState()
        .setCarouselOffset(drag.current.offset - dx / Math.max(count * 18, 80))
    }

    const onPointerUp = () => {
      if (!drag.current) return
      const spun = useSceneStore.getState().spinning
      drag.current = null
      if (spun) {
        useSceneStore.getState().snapCarousel()
        return
      }
      if (useSceneStore.getState().openedFolderId) {
        useSceneStore.getState().closeTop()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input:not([type="checkbox"]), textarea, [contenteditable]')) return
      if (event.key !== 'Escape' && target?.closest('.source-view')) return
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        useSceneStore.getState().nudgeCarousel(1)
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        useSceneStore.getState().nudgeCarousel(-1)
      }
      if (event.key === 'Escape') {
        useSceneStore.getState().closeTop()
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [camera, gl, scene])

  useFrame((_, delta) => {
    const state = useSceneStore.getState()
    if (state.spinning) return
    if (Math.abs(state.carouselOffset - state.carouselTarget) < 0.001) {
      if (state.carouselOffset !== state.carouselTarget) {
        state.setCarouselOffset(state.carouselTarget)
        state.snapCarousel()
      }
      return
    }
    const alpha = 1 - Math.exp(-delta * 8)
    state.setCarouselOffset(
      lerp(state.carouselOffset, state.carouselTarget, alpha),
    )
  })

  return null
}
