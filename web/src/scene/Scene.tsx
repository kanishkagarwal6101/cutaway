import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { PerspectiveCamera, Vector3, type Camera } from 'three'
import {
  CAMERA_FOV,
  carouselLayout,
  fileArcLayout,
  fitCarousel,
  fitOpened,
} from '../graph/layout'
import { placeSavedFiles } from '../graph/savedLayout'
import { sortFoldersByPipeline } from '../graph/pipeline'
import type { HandFrame } from '../hands/types'
import {
  folderLinesOfCode,
  visibleFiles,
  visibleFolders,
  visibleSymbols,
} from '../graph/visibility'
import { useSceneStore } from '../store'
import { CarouselControls } from './CarouselControls'
import { FileBlock } from './FileBlock'
import { FunctionBlock } from './FunctionBlock'
import { FolderPiece } from './FolderPiece'
import { GrabControls } from './GrabControls'
import { HandControls } from './HandControls'
import { ImportLines } from './ImportLines'
import { Bloom } from './Bloom'
import { LabelSync } from './LabelSync'
import { usePrefersReducedMotion } from './motion'
import { RequestDots } from './RequestDots'

type SceneProps = {
  handsRef: RefObject<HandFrame[]>
  labelOverlayRef: RefObject<HTMLDivElement | null>
}

const CAMERA_PITCH = (21 * Math.PI) / 180
/** Where the focused block sits, as a share of the stage height. */
const FOCUS_Y = 0.54

function worldPointAtScreen(
  camera: Camera,
  width: number,
  height: number,
  x: number,
  yFromTop: number,
  distance: number,
) {
  const point = new Vector3((x / width) * 2 - 1, 1 - (yFromTop / height) * 2, 0.5)
  point.unproject(camera)
  const direction = point.sub(camera.position).normalize()
  return camera.position.clone().add(direction.multiplyScalar(distance))
}

function FitCarouselCamera() {
  const { camera, gl, size } = useThree()
  const setCameraDistance = useSceneStore((state) => state.setCameraDistance)
  const files = useSceneStore((state) => state.files)
  const folders = useSceneStore((state) => state.folders)
  const symbols = useSceneStore((state) => state.symbols)
  const showSupport = useSceneStore((state) => state.showSupport)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const reducedMotion = usePrefersReducedMotion()
  const shownDistance = useRef<number | null>(null)
  const aspect = size.width / Math.max(size.height, 1)

  // Reframe when the level or the stage shape changes. Zooming still works in between.
  useEffect(() => {
    if (folders.length === 0) return
    if (openedFileId) {
      setCameraDistance(
        fitOpened(visibleSymbols(symbols, openedFileId).length, 'line', aspect),
      )
    } else if (openedFolderId) {
      setCameraDistance(
        fitOpened(visibleFiles(files, showSupport, openedFolderId).length, 'name', aspect),
      )
    } else {
      setCameraDistance(fitCarousel(visibleFolders(folders, showSupport).length, aspect))
    }
  }, [
    aspect,
    files,
    folders,
    openedFileId,
    openedFolderId,
    setCameraDistance,
    showSupport,
    symbols,
  ])

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    camera.near = 0.1
    camera.far = 80
    camera.updateProjectionMatrix()
  }, [camera])

  useFrame((_, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const target = useSceneStore.getState().cameraDistance
    const from = shownDistance.current
    const cameraDistance =
      from === null || reducedMotion || Math.abs(target - from) < 0.005
        ? target
        : from + (target - from) * (1 - Math.exp(-Math.min(delta, 0.033) * 9))
    if (useSceneStore.getState().folders.length > 0) {
      shownDistance.current = cameraDistance
    }
    camera.position.set(
      0,
      Math.sin(CAMERA_PITCH) * cameraDistance,
      Math.cos(CAMERA_PITCH) * cameraDistance,
    )
    camera.lookAt(0, 0, 0)
  })

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      setCameraDistance(
        useSceneStore.getState().cameraDistance + event.deltaY * 0.01,
      )
    }

    gl.domElement.addEventListener('wheel', onWheel, { passive: false })
    return () => gl.domElement.removeEventListener('wheel', onWheel)
  }, [gl, setCameraDistance])

  return null
}

function FocusSync() {
  const { camera, size } = useThree()
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const files = useSceneStore((state) => state.files)
  const symbols = useSceneStore((state) => state.symbols)
  const folders = useSceneStore((state) => state.folders)
  const showSupport = useSceneStore((state) => state.showSupport)
  const carouselOffset = useSceneStore((state) => state.carouselOffset)
  const setFocusPoint = useSceneStore((state) => state.setFocusPoint)
  const setFilePositions = useSceneStore((state) => state.setFilePositions)
  const setFolderPoses = useSceneStore((state) => state.setFolderPoses)
  const focusPoint = useSceneStore((state) => state.focusPoint)
  const poseKey = useRef('')

  useFrame(() => {
    const point = worldPointAtScreen(
      camera,
      size.width,
      size.height,
      size.width / 2,
      size.height * FOCUS_Y,
      camera.position.length(),
    )
    const current = useSceneStore.getState().focusPoint
    if (
      !current ||
      Math.abs(current[0] - point.x) > 0.001 ||
      Math.abs(current[1] - point.y) > 0.001 ||
      Math.abs(current[2] - point.z) > 0.001
    ) {
      setFocusPoint([point.x, point.y, point.z])
    }
    const nextFocus = useSceneStore.getState().focusPoint
    if (!nextFocus) return
    const key = `${carouselOffset.toFixed(4)}:${openedFolderId ?? ''}:${showSupport}:${folders.length}:${nextFocus.join(',')}`
    if (poseKey.current === key) return
    poseKey.current = key
    setFolderPoses(
      carouselLayout(
        sortFoldersByPipeline(visibleFolders(folders, showSupport)),
        carouselOffset,
        nextFocus,
        { pushedBack: Boolean(openedFolderId), openFolderId: openedFolderId },
      ),
    )
  })

  useEffect(() => {
    if (!openedFolderId || !focusPoint) return
    if (openedFileId) {
      setFilePositions(
        fileArcLayout(visibleSymbols(symbols, openedFileId), focusPoint, 'line'),
      )
      return
    }
    setFilePositions(
      placeSavedFiles(
        fileArcLayout(visibleFiles(files, showSupport, openedFolderId), focusPoint),
        useSceneStore.getState().savedFileOffsets,
        focusPoint,
      ),
    )
  }, [
    files,
    focusPoint,
    openedFileId,
    openedFolderId,
    setFilePositions,
    showSupport,
    symbols,
  ])

  return null
}

function FolderCarousel() {
  const files = useSceneStore((state) => state.files)
  const folders = useSceneStore((state) => state.folders)
  const showSupport = useSceneStore((state) => state.showSupport)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const symbols = useSceneStore((state) => state.symbols)
  const focusPoint = useSceneStore((state) => state.focusPoint)
  const shownFolders = useMemo(
    () => sortFoldersByPipeline(visibleFolders(folders, showSupport)),
    [folders, showSupport],
  )
  const maxFolderLines = Math.max(
    ...shownFolders.map((folder) =>
      folderLinesOfCode(files, folder.id, showSupport),
    ),
    1,
  )
  const openFiles = openedFolderId
    ? visibleFiles(files, showSupport, openedFolderId)
    : []
  const maxFileLines = Math.max(...openFiles.map((file) => file.linesOfCode), 1)
  const openSymbols = openedFileId ? visibleSymbols(symbols, openedFileId) : []
  const maxSymbolLines = Math.max(
    ...openSymbols.map((symbol) => symbol.linesOfCode),
    1,
  )

  return (
    <>
      <ImportLines />
      {shownFolders.map((folder) => (
        <FolderPiece key={folder.id} folder={folder} maxLines={maxFolderLines} />
      ))}
      {openedFolderId && focusPoint && !openedFileId
        ? openFiles
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((file) => (
              <FileBlock
                key={file.id}
                file={file}
                maxLines={maxFileLines}
                origin={focusPoint}
              />
            ))
        : null}
      {openedFileId && focusPoint
        ? openSymbols.map((symbol) => (
            <FunctionBlock
              key={symbol.id}
              symbol={symbol}
              maxLines={maxSymbolLines}
              origin={focusPoint}
            />
          ))
        : null}
    </>
  )
}

export function Scene({ handsRef, labelOverlayRef }: SceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 4.1, 15.5], fov: CAMERA_FOV }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#0b0d11']} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#d7e6f2', '#1a140c', 0.35]} />
      <FitCarouselCamera />
      <FocusSync />
      <FolderCarousel />
      <RequestDots />
      <LabelSync overlayRef={labelOverlayRef} />
      <GrabControls />
      <HandControls handsRef={handsRef} />
      <CarouselControls />
      <Bloom />
    </Canvas>
  )
}
