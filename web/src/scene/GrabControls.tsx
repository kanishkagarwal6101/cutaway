import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { useSceneStore } from '../store'

const raycaster = new Raycaster()
const pointer = new Vector2()
const hitPoint = new Vector3()
const dragPlane = new Plane()
const cameraDirection = new Vector3()

function setPointerFromClient(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement,
) {
  const rect = canvas.getBoundingClientRect()
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
}

export function GrabControls() {
  const { camera, gl } = useThree()
  const setGrabbed = useSceneStore((state) => state.setGrabbed)
  const moveFile = useSceneStore((state) => state.moveFile)
  const moveGrabbedToPointerRef = useRef<() => void>(() => {})

  const moveGrabbedToPointer = () => {
    const id = useSceneStore.getState().grabbedId
    const position = id ? useSceneStore.getState().filePositions[id] : null
    if (!id || !position) return

    raycaster.setFromCamera(pointer, camera)
    camera.getWorldDirection(cameraDirection)
    dragPlane.setFromNormalAndCoplanarPoint(
      cameraDirection,
      new Vector3(...position),
    )
    if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
      moveFile(id, [hitPoint.x, hitPoint.y, hitPoint.z])
    }
  }
  useEffect(() => {
    moveGrabbedToPointerRef.current = moveGrabbedToPointer
  })

  useEffect(() => {
    const canvas = gl.domElement

    const onPointerMove = (event: PointerEvent) => {
      if (!useSceneStore.getState().grabbedId) return
      setPointerFromClient(event.clientX, event.clientY, canvas)
      moveGrabbedToPointerRef.current()
    }

    const onPointerUp = () => {
      if (useSceneStore.getState().handGrabbing) return
      setGrabbed(null)
    }

    canvas.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      canvas.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [gl, setGrabbed])

  return null
}
